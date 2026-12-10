import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SparePartsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(companyId: string) {
    const [parts, suppliersCount, pendingPOs, usages] = await Promise.all([
      this.prisma.sparePart.findMany({ where: { companyId } }),
      this.prisma.supplier.count({ where: { companyId } }),
      this.prisma.purchaseOrder.count({ where: { companyId, status: { notIn: ['DELIVERED', 'CANCELLED'] } } }),
      this.prisma.servicePartUsage.findMany({ where: { companyId }, select: { quantityUsed: true } }),
    ]);

    const availableCount = parts.filter((p) => p.availableStock > p.minimumStock).length;
    const lowStockCount = parts.filter((p) => p.availableStock > 0 && p.availableStock <= p.minimumStock).length;
    const outOfStockCount = parts.filter((p) => p.availableStock <= 0).length;
    const totalStockValue = parts.reduce((sum, p) => sum + p.availableStock * p.unitPrice, 0);
    const partsUsedCount = usages.reduce((sum, u) => sum + u.quantityUsed, 0);

    return {
      totalSpareParts: parts.length,
      availableStock: availableCount,
      lowStockItems: lowStockCount,
      outOfStockItems: outOfStockCount,
      totalStockValue,
      totalSuppliers: suppliersCount,
      pendingPurchaseOrders: pendingPOs,
      partsUsedInServices: partsUsedCount,
    };
  }

  async findAll(companyId: string, query?: { category?: string; status?: string; search?: string }) {
    const where: any = { companyId };
    if (query?.category && query.category !== 'ALL') where.category = query.category;
    if (query?.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { partName: { contains: s, mode: 'insensitive' } },
        { partCode: { contains: s, mode: 'insensitive' } },
        { partId: { contains: s, mode: 'insensitive' } },
      ];
    }

    const parts = await this.prisma.sparePart.findMany({ where, orderBy: { createdAt: 'desc' } });
    if (query?.status && query.status !== 'ALL') {
      return parts.filter((p) => {
        if (query.status === 'Out of Stock') return p.availableStock <= 0;
        if (query.status === 'Low Stock') return p.availableStock > 0 && p.availableStock <= p.minimumStock;
        if (query.status === 'Available' || query.status === 'In Stock') return p.availableStock > p.minimumStock;
        return true;
      });
    }
    return parts;
  }

  async findOne(companyId: string, id: string) {
    const part = await this.prisma.sparePart.findFirst({ where: { id, companyId } });
    if (!part) throw new NotFoundException('Spare part not found');
    return part;
  }

  async create(companyId: string, dto: any) {
    const count = await this.prisma.sparePart.count({ where: { companyId } });
    const partId = dto.partId || `PRT-${String(count + 1).padStart(3, '0')}`;
    const partCode = dto.partCode || `SKU-${Math.floor(1000 + Math.random() * 9000)}`;

    return this.prisma.sparePart.create({
      data: {
        companyId,
        partId,
        partName: dto.partName,
        partCode,
        category: dto.category || 'General',
        brand: dto.brand || null,
        modelNumber: dto.modelNumber || null,
        description: dto.description || null,
        unit: dto.unit || 'Piece',
        availableStock: Number(dto.openingStock ?? dto.availableStock ?? 0),
        minimumStock: Number(dto.minimumStock ?? 5),
        unitPrice: Number(dto.unitPrice ?? 0),
        supplier: dto.supplier || null,
        partImage: dto.partImage || null,
      },
    });
  }

  async update(companyId: string, id: string, dto: any) {
    await this.findOne(companyId, id);
    return this.prisma.sparePart.update({
      where: { id },
      data: {
        partName: dto.partName,
        partCode: dto.partCode,
        category: dto.category,
        brand: dto.brand,
        modelNumber: dto.modelNumber,
        description: dto.description,
        unit: dto.unit,
        availableStock: dto.availableStock !== undefined ? Number(dto.availableStock) : undefined,
        minimumStock: dto.minimumStock !== undefined ? Number(dto.minimumStock) : undefined,
        unitPrice: dto.unitPrice !== undefined ? Number(dto.unitPrice) : undefined,
        supplier: dto.supplier,
        partImage: dto.partImage,
      },
    });
  }

  async remove(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.sparePart.delete({ where: { id } });
  }

  async getStockInList(companyId: string) {
    return this.prisma.stockIn.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' } });
  }

  async createStockIn(companyId: string, dto: any) {
    const qty = Number(dto.quantity);
    if (qty <= 0) throw new BadRequestException('Quantity must be greater than 0');
    const unitPrice = Number(dto.unitPrice ?? 0);
    const totalValue = Number(dto.totalValue ?? qty * unitPrice);
    const count = await this.prisma.stockIn.count({ where: { companyId } });
    const grnNo = dto.grnNo || `GRN-${new Date().getFullYear()}-${1049 + count}`;

    return this.prisma.$transaction(async (tx) => {
      if (dto.partId) {
        const part = await tx.sparePart.findFirst({ where: { id: dto.partId, companyId } });
        if (part) {
          await tx.sparePart.update({
            where: { id: part.id },
            data: { availableStock: part.availableStock + qty },
          });
        }
      }
      return tx.stockIn.create({
        data: {
          companyId,
          grnNo,
          date: dto.date ? new Date(dto.date) : new Date(),
          supplier: dto.supplier || 'Supplier',
          partId: dto.partId || null,
          partName: dto.partName || 'Spare Part',
          category: dto.category || null,
          quantity: qty,
          unitPrice,
          totalValue,
          status: dto.status || 'Received',
          notes: dto.notes || null,
        },
      });
    });
  }

  async getStockOutList(companyId: string) {
    return this.prisma.stockOut.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' } });
  }

  async createStockOut(companyId: string, dto: any) {
    const qty = Number(dto.quantity);
    if (qty <= 0) throw new BadRequestException('Quantity must be greater than 0');
    const unitPrice = Number(dto.unitPrice ?? 0);
    const totalValue = Number(dto.totalValue ?? qty * unitPrice);
    const count = await this.prisma.stockOut.count({ where: { companyId } });
    const issueNo = dto.issueNo || `ISS-${new Date().getFullYear()}-${1001 + count}`;

    return this.prisma.$transaction(async (tx) => {
      if (dto.partId) {
        const part = await tx.sparePart.findFirst({ where: { id: dto.partId, companyId } });
        if (part) {
          if (part.availableStock < qty) {
            throw new BadRequestException(`Insufficient stock. Available: ${part.availableStock}`);
          }
          await tx.sparePart.update({
            where: { id: part.id },
            data: { availableStock: part.availableStock - qty },
          });
        }
      }
      return tx.stockOut.create({
        data: {
          companyId,
          issueNo,
          date: dto.date ? new Date(dto.date) : new Date(),
          serviceRequest: dto.serviceRequest || null,
          technician: dto.technician || 'Technician',
          partId: dto.partId || null,
          partName: dto.partName || 'Spare Part',
          quantity: qty,
          unitPrice,
          totalValue,
          status: dto.status || 'Issued',
          notes: dto.notes || null,
        },
      });
    });
  }

  async stockIn(companyId: string, dto: { partId: string; quantity: number }) {
    const qty = Number(dto.quantity);
    if (qty <= 0) throw new BadRequestException('Quantity must be greater than 0');
    const part = await this.findOne(companyId, dto.partId);
    return this.prisma.sparePart.update({
      where: { id: part.id },
      data: { availableStock: part.availableStock + qty },
    });
  }

  async stockOut(companyId: string, dto: { partId: string; quantity: number }) {
    const qty = Number(dto.quantity);
    if (qty <= 0) throw new BadRequestException('Quantity must be greater than 0');
    const part = await this.findOne(companyId, dto.partId);
    if (part.availableStock < qty) {
      throw new BadRequestException(`Insufficient stock. Available: ${part.availableStock}`);
    }
    return this.prisma.sparePart.update({
      where: { id: part.id },
      data: { availableStock: part.availableStock - qty },
    });
  }

  async getLowStock(companyId: string) {
    const parts = await this.prisma.sparePart.findMany({ where: { companyId } });
    return parts.filter((p) => p.availableStock > 0 && p.availableStock <= p.minimumStock);
  }

  async getOutOfStock(companyId: string) {
    return this.prisma.sparePart.findMany({ where: { companyId, availableStock: { lte: 0 } } });
  }

  async getAdjustments(companyId: string) {
    return this.prisma.stockAdjustment.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' } });
  }

  async createAdjustment(companyId: string, userId: string, dto: any) {
    const part = await this.findOne(companyId, dto.partId);
    const actualStock = Number(dto.actualStock);
    if (actualStock < 0) throw new BadRequestException('Actual stock cannot be negative');

    const diff = actualStock - part.availableStock;
    const count = await this.prisma.stockAdjustment.count({ where: { companyId } });
    const adjustmentId = `ADJ-${1001 + count}`;

    return this.prisma.$transaction(async (tx) => {
      await tx.sparePart.update({
        where: { id: part.id },
        data: { availableStock: actualStock },
      });

      return tx.stockAdjustment.create({
        data: {
          companyId,
          adjustmentId,
          partId: part.id,
          partName: part.partName,
          previousStock: part.availableStock,
          actualStock,
          adjustmentQty: Math.abs(diff),
          adjustmentType: diff >= 0 ? 'Increase' : 'Decrease',
          reason: dto.reason || null,
          approvedBy: userId || 'Admin',
          remarks: dto.remarks || null,
        },
      });
    });
  }

  async getServicePartsUsage(companyId: string, filter?: { technicianId?: string; serviceOrderId?: string }) {
    const where: any = { companyId };
    if (filter?.technicianId) where.technicianId = filter.technicianId;
    if (filter?.serviceOrderId) where.serviceOrderId = filter.serviceOrderId;
    return this.prisma.servicePartUsage.findMany({ where, orderBy: { usageDate: 'desc' } });
  }

  async createServicePartsUsage(companyId: string, dto: any) {
    const part = await this.findOne(companyId, dto.partId);
    const qty = Number(dto.quantityUsed);
    if (qty <= 0) throw new BadRequestException('Quantity must be greater than 0');
    if (part.availableStock < qty) {
      throw new BadRequestException(`Insufficient stock. Available: ${part.availableStock}`);
    }

    const count = await this.prisma.servicePartUsage.count({ where: { companyId } });
    const usageId = `USG-${501 + count}`;

    return this.prisma.$transaction(async (tx) => {
      await tx.sparePart.update({
        where: { id: part.id },
        data: { availableStock: part.availableStock - qty },
      });

      return tx.servicePartUsage.create({
        data: {
          companyId,
          usageId,
          serviceOrderId: dto.serviceOrderId || null,
          workOrderId: dto.workOrderId || null,
          customerId: dto.customerId || null,
          customerName: dto.customerName || null,
          technicianId: dto.technicianId || null,
          technicianName: dto.technicianName || null,
          partId: part.id,
          partName: part.partName,
          partCode: part.partCode,
          quantityUsed: qty,
          unitPrice: part.unitPrice,
          totalAmount: qty * part.unitPrice,
          remarks: dto.remarks || null,
        },
      });
    });
  }
}
