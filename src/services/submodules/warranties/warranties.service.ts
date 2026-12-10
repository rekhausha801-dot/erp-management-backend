import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class WarrantiesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(companyId: string, query?: { status?: string; search?: string }) {
    const where: any = { companyId };
    if (query?.status && query.status !== 'ALL') {
      where.status = query.status;
    }
    if (query?.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { warrantyNumber: { contains: s, mode: 'insensitive' } },
        { customerName: { contains: s, mode: 'insensitive' } },
        { productName: { contains: s, mode: 'insensitive' } },
        { productSerial: { contains: s, mode: 'insensitive' } },
      ];
    }

    return this.prisma.warranty.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(companyId: string, id: string) {
    const warranty = await this.prisma.warranty.findFirst({
      where: { id, companyId },
    });
    if (!warranty) throw new NotFoundException('Warranty not found');
    return warranty;
  }

  async create(companyId: string, dto: any) {
    if (dto.serviceOrderId && dto.productSerial) {
      const existing = await this.prisma.warranty.findFirst({
        where: { companyId, serviceOrderId: dto.serviceOrderId, productSerial: dto.productSerial },
      });
      if (existing) {
        throw new BadRequestException('A warranty already exists for this Service Order and Serial Number.');
      }
    }

    const count = await this.prisma.warranty.count({ where: { companyId } });
    const warrantyNumber = dto.warrantyNumber || `WAR-${1001 + count}`;

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    let expiryDate: Date;
    if (dto.expiryDate) {
      expiryDate = new Date(dto.expiryDate);
    } else {
      const monthsMatch = String(dto.warrantyDuration || '12').match(/\d+/);
      const months = monthsMatch ? parseInt(monthsMatch[0], 10) : 12;
      expiryDate = new Date(startDate);
      expiryDate.setMonth(expiryDate.getMonth() + months);
    }

    const status = expiryDate < new Date() ? 'EXPIRED' : (dto.status || 'ACTIVE');

    return this.prisma.warranty.create({
      data: {
        companyId,
        warrantyNumber,
        customerId: dto.customerId || null,
        customerName: dto.customerName,
        customerContact: dto.customerContact || null,
        serviceOrderId: dto.serviceOrderId || null,
        workOrderId: dto.workOrderId || null,
        productName: dto.productName,
        productSerial: dto.productSerial,
        warrantyType: dto.warrantyType || 'STANDARD',
        warrantyDuration: dto.warrantyDuration || '12 Months',
        startDate,
        expiryDate,
        partsCoverage: dto.partsCoverage !== undefined ? Boolean(dto.partsCoverage) : true,
        labourCoverage: dto.labourCoverage !== undefined ? Boolean(dto.labourCoverage) : true,
        warrantyTerms: dto.warrantyTerms || null,
        excludedParts: dto.excludedParts || null,
        status,
      },
    });
  }

  async update(companyId: string, id: string, dto: any) {
    await this.findOne(companyId, id);
    return this.prisma.warranty.update({
      where: { id },
      data: {
        productName: dto.productName,
        productSerial: dto.productSerial,
        warrantyType: dto.warrantyType,
        warrantyDuration: dto.warrantyDuration,
        partsCoverage: dto.partsCoverage,
        labourCoverage: dto.labourCoverage,
        warrantyTerms: dto.warrantyTerms,
        excludedParts: dto.excludedParts,
        status: dto.status,
      },
    });
  }

  async remove(companyId: string, id: string) {
    const warranty = await this.findOne(companyId, id);
    const linkedClaims = await this.prisma.warrantyClaim.count({
      where: { companyId, warrantyId: warranty.id },
    });
    if (linkedClaims > 0) {
      throw new BadRequestException('Cannot delete warranty with existing warranty claims.');
    }
    return this.prisma.warranty.delete({ where: { id } });
  }

  async findByCustomer(companyId: string, customerId: string) {
    return this.prisma.warranty.findMany({
      where: { companyId, customerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async checkCoverage(
    companyId: string,
    query: { customerId?: string; serialNumber?: string; serviceOrderId?: string },
  ) {
    const where: any = { companyId };
    if (query.customerId) where.customerId = query.customerId;
    if (query.serialNumber) where.productSerial = query.serialNumber;
    if (query.serviceOrderId) where.serviceOrderId = query.serviceOrderId;

    const warranty = await this.prisma.warranty.findFirst({
      where,
      orderBy: { expiryDate: 'desc' },
    });

    if (!warranty) {
      return { covered: false, status: 'NOT_FOUND', warranty: null };
    }

    const isExpired = new Date(warranty.expiryDate) < new Date() || warranty.status === 'EXPIRED';
    return {
      covered: !isExpired && warranty.status === 'ACTIVE',
      status: isExpired ? 'EXPIRED' : warranty.status,
      warranty,
    };
  }

  async getDashboardSummary(companyId: string) {
    const now = new Date();
    const soon = new Date();
    soon.setDate(soon.getDate() + 30);

    const [warranties, totalClaims] = await Promise.all([
      this.prisma.warranty.findMany({
        where: { companyId },
        select: { status: true, expiryDate: true },
      }),
      this.prisma.warrantyClaim.count({ where: { companyId } }),
    ]);

    let activeWarranties = 0;
    let expiredWarranties = 0;
    let expiringSoon = 0;

    for (const w of warranties) {
      const exp = new Date(w.expiryDate);
      if (exp < now || w.status === 'EXPIRED') {
        expiredWarranties++;
      } else {
        activeWarranties++;
        if (exp <= soon) expiringSoon++;
      }
    }

    return {
      totalWarranties: warranties.length,
      activeWarranties,
      expiredWarranties,
      expiringSoon,
      totalClaims,
    };
  }
}
