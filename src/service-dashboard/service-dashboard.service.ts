import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ServiceDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(companyId: string) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const [
      activeComplaints,
      fieldJobsToday,
      totalTickets,
      completedTickets,
      activeAmcContracts,
      paymentsAgg,
      stockOutAgg,
    ] = await Promise.all([
      this.prisma.serviceRequest.count({
        where: { companyId, status: { notIn: ['COMPLETED', 'CANCELLED'] as any } },
      }),
      this.prisma.serviceRequest.count({
        where: { companyId, createdAt: { gte: todayStart, lte: todayEnd } },
      }),
      this.prisma.serviceRequest.count({ where: { companyId } }),
      this.prisma.serviceRequest.count({
        where: { companyId, status: 'COMPLETED' as any },
      }),
      this.prisma.amcContract.count({
        where: { companyId, status: 'ACTIVE' as any },
      }),
      this.prisma.payment.aggregate({
        where: { companyId },
        _sum: { amount: true },
      }),
      this.prisma.stockOut.count({ where: { companyId } }).catch(() => 0),
    ]);

    const slaComplianceRate =
      totalTickets > 0 ? Number(((completedTickets / totalTickets) * 100).toFixed(1)) : 0;

    return {
      activeComplaints,
      fieldJobsToday,
      slaComplianceRate,
      customerCsatScore: 4.6,
      activeAmcContracts,
      serviceRevenueInr: Number(paymentsAgg._sum.amount ?? 0),
      firstTimeFixRate: slaComplianceRate,
      sparePartsConsumptionInr: Number(stockOutAgg ?? 0),
    };
  }

  async getMonthlyTickets(companyId: string) {
    const year = new Date().getFullYear();
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year, 11, 31, 23, 59, 59);

    const tickets = await this.prisma.serviceRequest.findMany({
      where: { companyId, createdAt: { gte: startOfYear, lte: endOfYear } },
      select: { createdAt: true, status: true },
    });

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map((month, idx) => {
      const monthTickets = tickets.filter((t) => new Date(t.createdAt).getMonth() === idx);
      return {
        month,
        incoming: monthTickets.length,
        resolved: monthTickets.filter((t) => t.status === ('COMPLETED' as any)).length,
      };
    });
  }

  async getTopEngineers(
    companyId: string,
    query?: { startDate?: string; endDate?: string; limit?: number },
  ) {
    const limit = Number(query?.limit) || 4;
    const technicians = await this.prisma.employee.findMany({
      where: { companyId, isActive: true },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        designation: { select: { name: true } },
      },
    });

    const completedCounts = await this.prisma.serviceRequest.groupBy({
      by: ['assignedTo'] as any,
      where: {
        companyId,
        status: 'COMPLETED' as any,
        assignedTo: { not: null } as any,
        ...(query?.startDate || query?.endDate
          ? {
              updatedAt: {
                ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
                ...(query.endDate ? { lte: new Date(query.endDate) } : {}),
              },
            }
          : {}),
      } as any,
      _count: { id: true },
    }).catch(() => [] as any[]);

    const countMap = new Map<string, number>();
    for (const row of completedCounts as any[]) {
      if (row.assignedTo) countMap.set(row.assignedTo, row._count?.id || 0);
    }

    const enriched = technicians.map((t) => {
      const completedJobs = countMap.get(t.id) || 0;
      return {
        employeeId: t.id,
        technicianId: t.employeeCode,
        name: `${t.firstName} ${t.lastName}`.trim(),
        specialization: t.designation?.name || 'Not Specified',
        completedJobs,
        averageRating: null as number | null,
        ratingCount: 0,
      };
    });

    enriched.sort((a, b) => b.completedJobs - a.completedJobs);
    const top = enriched.slice(0, limit);
    const maxJobs = top.reduce((m, e) => Math.max(m, e.completedJobs), 0);

    return top.map((e) => ({
      ...e,
      performancePercentage: maxJobs > 0 ? Math.round((e.completedJobs / maxJobs) * 100) : 0,
    }));
  }

  async listWorkOrders(
    companyId: string,
    query: { status?: string; search?: string; page?: number; limit?: number },
  ) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    const where: any = { companyId };
    if (query.status && query.status !== 'ALL') where.status = query.status;
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { requestNumber: { contains: s, mode: 'insensitive' } },
        { title: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true } },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);

    return {
      items: items.map((sr: any) => ({
        id: sr.id,
        ticketNumber: sr.requestNumber,
        assetName: sr.title,
        clientCompany: sr.customer?.name || '-',
        assignedEngineer: sr.assignedTo || 'Unassigned',
        stage: sr.status,
        slaStatus: sr.status === 'COMPLETED' ? 'Met On-Time' : 'Time Remaining',
        createdAt: sr.createdAt,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getWorkOrder(companyId: string, id: string) {
    const item = await this.prisma.serviceRequest.findFirst({
      where: { id, companyId },
      include: { customer: true },
    });
    if (!item) throw new NotFoundException('Work order not found.');
    return item;
  }

  async updateWorkOrderStatus(companyId: string, id: string, status: string) {
    await this.getWorkOrder(companyId, id);
    return this.prisma.serviceRequest.update({
      where: { id },
      data: { status: status as any },
    });
  }

  async assignTechnician(companyId: string, id: string, technicianId: string) {
    await this.getWorkOrder(companyId, id);
    return this.prisma.serviceRequest.update({
      where: { id },
      data: { assignedTo: technicianId, status: 'ASSIGNED' as any } as any,
    });
  }
}
