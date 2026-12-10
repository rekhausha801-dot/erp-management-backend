import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateProductDepartmentMappingDto,
  CreateProductDto,
  CreateProductVariantDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private generateInternalSku(): string {
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `PRD-${rand}`;
  }

  private generateInternalBarcode(prefix = 'ERP'): string {
    const ts = Date.now().toString(36).toUpperCase();
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${ts}-${rand}`;
  }

  async getDepartments(companyId: string) {
    return this.prisma.department.findMany({
      where: { companyId, deletedAt: null },
      include: {
        manager: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async getBrands(companyId: string) {
    return this.prisma.brand.findMany({
      where: { companyId, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async createBrand(companyId: string, name: string, code?: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Brand name is required');
    const existing = await this.prisma.brand.findUnique({
      where: { companyId_name: { companyId, name: trimmed } },
    });
    if (existing) return existing;
    return this.prisma.brand.create({
      data: { companyId, name: trimmed, code: code?.trim() || null },
    });
  }

  async getCategories(companyId: string) {
    return this.prisma.category.findMany({
      where: { companyId, isActive: true },
      include: { subcategories: { where: { isActive: true }, orderBy: { name: 'asc' } } },
      orderBy: { name: 'asc' },
    });
  }

  async findAll(
    companyId: string,
    query: {
      search?: string;
      brandId?: string;
      categoryId?: string;
      departmentId?: string;
      status?: string;
      productType?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const skip = (page - 1) * limit;

    const where: any = { companyId, deletedAt: null };

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { sku: { contains: s, mode: 'insensitive' } },
        { barcode: { contains: s, mode: 'insensitive' } },
        { mpn: { contains: s, mode: 'insensitive' } },
      ];
    }

    if (query.brandId && query.brandId !== 'ALL') where.brandId = query.brandId;
    if (query.categoryId && query.categoryId !== 'ALL') where.categoryId = query.categoryId;
    if (query.status && query.status !== 'ALL') where.status = query.status;
    if (query.productType && query.productType !== 'ALL') where.productType = query.productType;

    if (query.departmentId && query.departmentId !== 'ALL') {
      if (query.departmentId === 'UNASSIGNED') {
        where.isCommon = false;
        where.departmentMappings = { none: { isActive: true } };
      } else {
        where.OR = [
          { isCommon: true },
          { departmentMappings: { some: { departmentId: query.departmentId, isActive: true } } },
        ];
      }
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          brand: true,
          category: true,
          subcategory: true,
          variants: true,
          media: true,
          departmentMappings: {
            include: {
              department: {
                include: {
                  manager: { select: { id: true, firstName: true, lastName: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(companyId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, companyId, deletedAt: null },
      include: {
        brand: true,
        category: true,
        subcategory: true,
        variants: true,
        media: true,
        departmentMappings: {
          include: {
            department: {
              include: {
                manager: { select: { id: true, firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async findByBarcode(companyId: string, barcode: string) {
    const product = await this.prisma.product.findFirst({
      where: { companyId, barcode, deletedAt: null },
      include: { brand: true, category: true, variants: true, departmentMappings: true },
    });
    if (product) return { type: 'PRODUCT', product };

    const variant = await this.prisma.productVariant.findFirst({
      where: { barcode, product: { companyId, deletedAt: null } },
      include: { product: { include: { brand: true, category: true } } },
    });
    if (variant) return { type: 'VARIANT', variant, product: variant.product };

    throw new NotFoundException(`No product or variant found for barcode: ${barcode}`);
  }

  async getProductsByDepartment(companyId: string, departmentId: string) {
    const dept = await this.prisma.department.findFirst({
      where: { id: departmentId, companyId, deletedAt: null },
    });
    if (!dept) throw new NotFoundException('Department not found');

    return this.prisma.product.findMany({
      where: {
        companyId,
        deletedAt: null,
        status: 'Active',
        OR: [
          { isCommon: true },
          { departmentMappings: { some: { departmentId, isActive: true } } },
        ],
      },
      include: {
        brand: true,
        category: true,
        variants: true,
        departmentMappings: { where: { departmentId, isActive: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(companyId: string, dto: CreateProductDto) {
    if (
      dto.minSellingPrice !== undefined &&
      dto.sellingPrice !== undefined &&
      dto.minSellingPrice > dto.sellingPrice
    ) {
      throw new BadRequestException('Minimum selling price cannot exceed standard selling price');
    }

    const sku = dto.sku?.trim() || this.generateInternalSku();
    const barcode = dto.barcode?.trim() || this.generateInternalBarcode('PRD');

    const existingSku = await this.prisma.product.findUnique({
      where: { companyId_sku: { companyId, sku } },
    });
    if (existingSku) throw new ConflictException(`Product SKU "${sku}" already exists`);

    const existingBarcode = await this.prisma.product.findUnique({ where: { barcode } });
    if (existingBarcode) throw new ConflictException(`Barcode "${barcode}" already exists`);

    return this.prisma.$transaction(async (tx) => {
      let brandId = dto.brandId || null;
      if (!brandId && dto.brandName?.trim()) {
        const brand = await tx.brand.upsert({
          where: { companyId_name: { companyId, name: dto.brandName.trim() } },
          update: {},
          create: { companyId, name: dto.brandName.trim() },
        });
        brandId = brand.id;
      }

      let categoryId = dto.categoryId || null;
      if (!categoryId && dto.categoryName?.trim()) {
        const category = await tx.category.upsert({
          where: { companyId_name: { companyId, name: dto.categoryName.trim() } },
          update: {},
          create: { companyId, name: dto.categoryName.trim() },
        });
        categoryId = category.id;
      }

      let subcategoryId = dto.subcategoryId || null;
      if (!subcategoryId && categoryId && dto.subcategoryName?.trim()) {
        const sub = await tx.subcategory.upsert({
          where: {
            companyId_categoryId_name: {
              companyId,
              categoryId,
              name: dto.subcategoryName.trim(),
            },
          },
          update: {},
          create: { companyId, categoryId, name: dto.subcategoryName.trim() },
        });
        subcategoryId = sub.id;
      }

      const product = await tx.product.create({
        data: {
          companyId,
          sku,
          name: dto.name.trim(),
          brandId,
          categoryId,
          subcategoryId,
          productType: dto.productType || 'Goods',
          status: dto.status || 'Active',
          description: dto.description || null,
          modelNumber: dto.modelNumber || null,
          manufacturer: dto.manufacturer || null,
          size: dto.size || null,
          color: dto.color || null,
          material: dto.material || null,
          weightKg: dto.weightKg ?? null,
          dimensions: dto.dimensions || null,
          uom: dto.uom || 'PCS',
          warrantyMonths: dto.warrantyMonths ?? 0,
          technicalSpecs: dto.technicalSpecs ?? undefined,
          costPrice: dto.costPrice ?? 0,
          sellingPrice: dto.sellingPrice ?? 0,
          mrp: dto.mrp ?? 0,
          wholesalePrice: dto.wholesalePrice ?? null,
          retailPrice: dto.retailPrice ?? null,
          dealerPrice: dto.dealerPrice ?? null,
          minSellingPrice: dto.minSellingPrice ?? null,
          discountPercent: dto.discountPercent ?? 0,
          hsnCode: dto.hsnCode || null,
          gstRate: dto.gstRate ?? 18,
          taxInclusive: dto.taxInclusive ?? false,
          barcode,
          mpn: dto.mpn || null,
          alternateCode: dto.alternateCode || null,
          imageUrl: dto.imageUrl || null,
          isCommon: dto.isCommon ?? false,
        },
      });

      if (dto.variants?.length) {
        for (let i = 0; i < dto.variants.length; i++) {
          const v = dto.variants[i];
          const vSku = v.variantSku?.trim() || `${sku}-V${i + 1}`;
          const vBarcode = v.barcode?.trim() || this.generateInternalBarcode('VAR');
          await tx.productVariant.create({
            data: {
              productId: product.id,
              variantSku: vSku,
              size: v.size || null,
              color: v.color || null,
              model: v.model || null,
              attributes: v.attributes ?? undefined,
              costPrice: v.costPrice ?? null,
              sellingPrice: v.sellingPrice ?? 0,
              mrp: v.mrp ?? null,
              wholesalePrice: v.wholesalePrice ?? null,
              retailPrice: v.retailPrice ?? null,
              dealerPrice: v.dealerPrice ?? null,
              barcode: vBarcode,
              status: v.status || 'Active',
            },
          });
        }
      }

      if (dto.departmentMappings?.length) {
        for (const m of dto.departmentMappings) {
          await tx.productDepartmentMapping.create({
            data: {
              companyId,
              productId: product.id,
              departmentId: m.departmentId,
              departmentProductCode: m.departmentProductCode || null,
              sellingPriceOverride: m.sellingPriceOverride ?? null,
              warehouseId: m.warehouseId || null,
              usualOrderQty: m.usualOrderQty ?? 10,
              minQty: m.minQty ?? 1,
              preferredSupplierId: m.preferredSupplierId || null,
              isActive: m.isActive ?? true,
            },
          });
        }
      }

      return tx.product.findUnique({
        where: { id: product.id },
        include: {
          brand: true,
          category: true,
          subcategory: true,
          variants: true,
          departmentMappings: { include: { department: true } },
        },
      });
    });
  }

  async update(companyId: string, id: string, dto: UpdateProductDto) {
    const existing = await this.findOne(companyId, id);
    if (
      dto.minSellingPrice !== undefined &&
      dto.sellingPrice !== undefined &&
      dto.minSellingPrice > dto.sellingPrice
    ) {
      throw new BadRequestException('Minimum selling price cannot exceed standard selling price');
    }

    return this.prisma.product.update({
      where: { id: existing.id },
      data: {
        name: dto.name ?? existing.name,
        productType: dto.productType ?? existing.productType,
        status: dto.status ?? existing.status,
        description: dto.description !== undefined ? dto.description : existing.description,
        modelNumber: dto.modelNumber !== undefined ? dto.modelNumber : existing.modelNumber,
        manufacturer: dto.manufacturer !== undefined ? dto.manufacturer : existing.manufacturer,
        size: dto.size !== undefined ? dto.size : existing.size,
        color: dto.color !== undefined ? dto.color : existing.color,
        material: dto.material !== undefined ? dto.material : existing.material,
        weightKg: dto.weightKg !== undefined ? dto.weightKg : existing.weightKg,
        dimensions: dto.dimensions !== undefined ? dto.dimensions : existing.dimensions,
        uom: dto.uom ?? existing.uom,
        warrantyMonths: dto.warrantyMonths !== undefined ? dto.warrantyMonths : existing.warrantyMonths,
        costPrice: dto.costPrice !== undefined ? dto.costPrice : existing.costPrice,
        sellingPrice: dto.sellingPrice !== undefined ? dto.sellingPrice : existing.sellingPrice,
        mrp: dto.mrp !== undefined ? dto.mrp : existing.mrp,
        wholesalePrice: dto.wholesalePrice !== undefined ? dto.wholesalePrice : existing.wholesalePrice,
        retailPrice: dto.retailPrice !== undefined ? dto.retailPrice : existing.retailPrice,
        dealerPrice: dto.dealerPrice !== undefined ? dto.dealerPrice : existing.dealerPrice,
        minSellingPrice: dto.minSellingPrice !== undefined ? dto.minSellingPrice : existing.minSellingPrice,
        discountPercent: dto.discountPercent !== undefined ? dto.discountPercent : existing.discountPercent,
        hsnCode: dto.hsnCode !== undefined ? dto.hsnCode : existing.hsnCode,
        gstRate: dto.gstRate !== undefined ? dto.gstRate : existing.gstRate,
        taxInclusive: dto.taxInclusive !== undefined ? dto.taxInclusive : existing.taxInclusive,
        mpn: dto.mpn !== undefined ? dto.mpn : existing.mpn,
        alternateCode: dto.alternateCode !== undefined ? dto.alternateCode : existing.alternateCode,
        imageUrl: dto.imageUrl !== undefined ? dto.imageUrl : existing.imageUrl,
        isCommon: dto.isCommon !== undefined ? dto.isCommon : existing.isCommon,
      },
      include: {
        brand: true,
        category: true,
        subcategory: true,
        variants: true,
        departmentMappings: { include: { department: true } },
      },
    });
  }

  async remove(companyId: string, id: string) {
    const existing = await this.findOne(companyId, id);
    return this.prisma.product.update({
      where: { id: existing.id },
      data: { status: 'Inactive', deletedAt: new Date() },
    });
  }

  async addDepartmentMapping(
    companyId: string,
    productId: string,
    dto: CreateProductDepartmentMappingDto,
  ) {
    await this.findOne(companyId, productId);
    const dept = await this.prisma.department.findFirst({
      where: { id: dto.departmentId, companyId, deletedAt: null },
    });
    if (!dept) throw new BadRequestException('Invalid Department ID');

    return this.prisma.productDepartmentMapping.upsert({
      where: { productId_departmentId: { productId, departmentId: dto.departmentId } },
      update: {
        departmentProductCode: dto.departmentProductCode ?? undefined,
        sellingPriceOverride: dto.sellingPriceOverride ?? undefined,
        warehouseId: dto.warehouseId ?? undefined,
        usualOrderQty: dto.usualOrderQty ?? 10,
        minQty: dto.minQty ?? 1,
        preferredSupplierId: dto.preferredSupplierId ?? undefined,
        isActive: dto.isActive ?? true,
      },
      create: {
        companyId,
        productId,
        departmentId: dto.departmentId,
        departmentProductCode: dto.departmentProductCode || null,
        sellingPriceOverride: dto.sellingPriceOverride ?? null,
        warehouseId: dto.warehouseId || null,
        usualOrderQty: dto.usualOrderQty ?? 10,
        minQty: dto.minQty ?? 1,
        preferredSupplierId: dto.preferredSupplierId || null,
        isActive: dto.isActive ?? true,
      },
      include: { department: true },
    });
  }

  async removeDepartmentMapping(companyId: string, productId: string, mappingId: string) {
    await this.findOne(companyId, productId);
    return this.prisma.productDepartmentMapping.delete({
      where: { id: mappingId },
    });
  }

  async addVariant(companyId: string, productId: string, dto: CreateProductVariantDto) {
    const product = await this.findOne(companyId, productId);
    const variantSku = dto.variantSku?.trim() || `${product.sku}-V${Date.now().toString().slice(-4)}`;
    const barcode = dto.barcode?.trim() || this.generateInternalBarcode('VAR');

    return this.prisma.productVariant.create({
      data: {
        productId: product.id,
        variantSku,
        size: dto.size || null,
        color: dto.color || null,
        model: dto.model || null,
        attributes: dto.attributes ?? undefined,
        costPrice: dto.costPrice ?? null,
        sellingPrice: dto.sellingPrice ?? 0,
        mrp: dto.mrp ?? null,
        wholesalePrice: dto.wholesalePrice ?? null,
        retailPrice: dto.retailPrice ?? null,
        dealerPrice: dto.dealerPrice ?? null,
        barcode,
        status: dto.status || 'Active',
      },
    });
  }

  async removeVariant(companyId: string, productId: string, variantId: string) {
    await this.findOne(companyId, productId);
    return this.prisma.productVariant.delete({ where: { id: variantId } });
  }
}
