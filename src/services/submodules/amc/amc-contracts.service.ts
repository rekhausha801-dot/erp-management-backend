import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class AmcContractsService {
  constructor(private readonly prisma: PrismaService) {}

  private parseDate(val: any): Date | null {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    const str = String(val).trim();
    const ddmmyyyy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(str);
    if (ddmmyyyy) {
      const [, dd, mm, yyyy] = ddmmyyyy;
      const d = new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
      return isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  }

  async findAll(companyId: string, query?: { status?: string; contractType?: string; customerId?: string; search?: string }) {
    const where: any = { companyId };
    if (query?.status && query.status !== 'ALL') where.status = query.status;
    if (query?.contractType && query.contractType !== 'ALL') where.contractType = query.contractType;
    if (query?.customerId) where.customerId = query.customerId;
    if (query?.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { amcId: { contains: s, mode: 'insensitive' } },
        { customerName: { contains: s, mode: 'insensitive' } },
        { serviceType: { contains: s, mode: 'insensitive' } },
      ];
    }
    return this.prisma.amcContract.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { visits: { orderBy: { scheduledDate: 'asc' } } },
    });
  }

  async findOne(companyId: string, id: string) {
    const contract = await this.prisma.amcContract.findFirst({
      where: { id, companyId },
      include: {
        visits: { orderBy: { scheduledDate: 'asc' } },
        renewals: { orderBy: { renewedAt: 'desc' } },
      },
    });
    if (!contract) throw new NotFoundException('AMC Contract not found');
    return contract;
  }

  async create(companyId: string, dto: any) {
    const count = await this.prisma.amcContract.count({ where: { companyId } });
    const amcId = dto.amcId || `AMC${String(count + 1).padStart(3, '0')}`;

    const totalVisits = Number(dto.totalVisits) || 4;
    const completedVisits = Math.min(Number(dto.completedVisits) || 0, totalVisits);
    const remainingVisits = Math.max(totalVisits - completedVisits, 0);

    const startDate = this.parseDate(dto.startDate) || new Date();
    const endDate = this.parseDate(dto.endDate) || new Date(new Date(startDate).setFullYear(startDate.getFullYear() + 1));
    const nextServiceDate = this.parseDate(dto.nextServiceDate);

    return this.prisma.amcContract.create({
      data: {
        companyId,
        amcId,
        customerId: dto.customerId || null,
        customerName: dto.customerName || dto.customer || 'Customer',
        contractType: dto.contractType || 'Comprehensive',
        serviceType: dto.serviceType || 'General Maintenance',
        startDate,
        endDate,
        contractAmount: Number(dto.contractAmount) || 0,
        totalVisits,
        completedVisits,
        remainingVisits,
        nextServiceDate,
        status: dto.status || 'Active',
        description: dto.description || dto.scopeNotes || null,
        contractDocument: dto.contractDocument || null,
        previousContractId: dto.previousContractId || null,
      },
    });
  }

  async update(companyId: string, id: string, dto: any) {
    const existing = await this.findOne(companyId, id);
    const totalVisits = dto.totalVisits !== undefined ? Number(dto.totalVisits) : existing.totalVisits;
    const completedVisits = dto.completedVisits !== undefined ? Math.min(Number(dto.completedVisits), totalVisits) : existing.completedVisits;
    const remainingVisits = Math.max(totalVisits - completedVisits, 0);

    return this.prisma.amcContract.update({
      where: { id },
      data: {
        customerId: dto.customerId !== undefined ? dto.customerId : existing.customerId,
        customerName: dto.customerName || dto.customer || existing.customerName,
        contractType: dto.contractType ?? existing.contractType,
        serviceType: dto.serviceType ?? existing.serviceType,
        startDate: this.parseDate(dto.startDate) || existing.startDate,
        endDate: this.parseDate(dto.endDate) || existing.endDate,
        nextServiceDate: this.parseDate(dto.nextServiceDate) || existing.nextServiceDate,
        contractAmount: dto.contractAmount !== undefined ? Number(dto.contractAmount) : existing.contractAmount,
        totalVisits,
        completedVisits,
        remainingVisits,
        status: dto.status ?? existing.status,
        description: dto.description !== undefined ? dto.description : (dto.scopeNotes ?? existing.description),
        contractDocument: dto.contractDocument !== undefined ? dto.contractDocument : existing.contractDocument,
      },
    });
  }

  async remove(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.amcContract.delete({ where: { id } });
  }

  async renew(companyId: string, id: string, dto: any) {
    const oldContract = await this.findOne(companyId, id);
    return this.prisma.$transaction(async (tx) => {
      const count = await tx.amcContract.count({ where: { companyId } });
      const amcId = `AMC${String(count + 1).padStart(3, '0')}`;
      const startDate = dto.startDate ? new Date(dto.startDate) : new Date(oldContract.endDate);
      const endDate = dto.endDate ? new Date(dto.endDate) : new Date(new Date(startDate).setFullYear(startDate.getFullYear() + 1));
      const totalVisits = Number(dto.totalVisits) || oldContract.totalVisits;

      const renewed = await tx.amcContract.create({
        data: {
          companyId,
          amcId,
          customerId: oldContract.customerId,
          customerName: oldContract.customerName,
          contractType: dto.contractType || oldContract.contractType,
          serviceType: dto.serviceType || oldContract.serviceType,
          startDate,
          endDate,
          contractAmount: dto.contractAmount !== undefined ? Number(dto.contractAmount) : oldContract.contractAmount,
          totalVisits,
          completedVisits: 0,
          remainingVisits: totalVisits,
          status: 'Active',
          description: dto.description || oldContract.description,
          previousContractId: oldContract.id,
        },
      });

      await tx.amcRenewalHistory.create({
        data: {
          companyId,
          amcContractId: oldContract.id,
          renewedToId: renewed.id,
          remarks: dto.remarks || `Renewed to ${renewed.amcId}`,
        },
      });

      return renewed;
    });
  }

  async getDashboardSummary(companyId: string) {
    const now = new Date();
    const soon = new Date();
    soon.setDate(soon.getDate() + 30);

    const contracts = await this.prisma.amcContract.findMany({ where: { companyId } });
    let activeContracts = 0;
    let expiredContracts = 0;
    let upcomingRenewals = 0;
    let totalVisits = 0;
    let completedVisits = 0;
    let remainingVisits = 0;

    for (const c of contracts) {
      totalVisits += c.totalVisits;
      completedVisits += c.completedVisits;
      remainingVisits += c.remainingVisits;
      if (c.status === 'Expired' || new Date(c.endDate) < now) {
        expiredContracts++;
      } else if (c.status === 'Active') {
        activeContracts++;
        if (new Date(c.endDate) <= soon) upcomingRenewals++;
      }
    }

    return {
      totalContracts: contracts.length,
      activeContracts,
      expiredContracts,
      upcomingRenewals,
      totalVisits,
      completedVisits,
      remainingVisits,
    };
  }
}
