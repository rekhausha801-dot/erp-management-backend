import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class AmcVisitsService {
  constructor(private readonly prisma: PrismaService) {}

  async createForContract(companyId: string, amcContractId: string, dto: any) {
    const contract = await this.prisma.amcContract.findFirst({ where: { id: amcContractId, companyId } });
    if (!contract) throw new NotFoundException('AMC Contract not found');

    const count = await this.prisma.amcVisit.count({ where: { companyId } });
    const visitNumber = dto.visitNumber || `AMCV-${1001 + count}`;

    return this.prisma.amcVisit.create({
      data: {
        companyId,
        visitNumber,
        amcContractId,
        customerId: contract.customerId,
        serviceType: dto.serviceType || contract.serviceType,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : new Date(),
        assignedTechnicianId: dto.assignedTechnicianId || null,
        assignedTechnicianName: dto.assignedTechnicianName || null,
        status: dto.assignedTechnicianId ? 'Assigned' : (dto.status || 'Scheduled'),
        workDescription: dto.workDescription || null,
      },
    });
  }

  async findByContract(companyId: string, amcContractId: string) {
    return this.prisma.amcVisit.findMany({
      where: { companyId, amcContractId },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  async findAll(companyId: string, query?: { technicianId?: string; status?: string }) {
    const where: any = { companyId };
    if (query?.technicianId) where.assignedTechnicianId = query.technicianId;
    if (query?.status && query.status !== 'ALL') where.status = query.status;
    return this.prisma.amcVisit.findMany({
      where,
      orderBy: { scheduledDate: 'asc' },
      include: { amcContract: { select: { amcId: true, customerName: true } } },
    });
  }

  async findOne(companyId: string, visitId: string) {
    const visit = await this.prisma.amcVisit.findFirst({
      where: { id: visitId, companyId },
      include: { amcContract: true },
    });
    if (!visit) throw new NotFoundException('AMC Visit not found');
    return visit;
  }

  async update(companyId: string, visitId: string, dto: any) {
    const existing = await this.findOne(companyId, visitId);
    const becomingCompleted = dto.status === 'Completed' && existing.status !== 'Completed';

    return this.prisma.$transaction(async (tx) => {
      if (becomingCompleted) {
        const contract = await tx.amcContract.findUnique({ where: { id: existing.amcContractId } });
        if (contract && contract.completedVisits < contract.totalVisits) {
          const newCompleted = contract.completedVisits + 1;
          await tx.amcContract.update({
            where: { id: contract.id },
            data: {
              completedVisits: newCompleted,
              remainingVisits: Math.max(contract.totalVisits - newCompleted, 0),
            },
          });
        }
      }

      return tx.amcVisit.update({
        where: { id: visitId },
        data: {
          assignedTechnicianId: dto.assignedTechnicianId !== undefined ? dto.assignedTechnicianId : existing.assignedTechnicianId,
          assignedTechnicianName: dto.assignedTechnicianName !== undefined ? dto.assignedTechnicianName : existing.assignedTechnicianName,
          status: dto.status ?? existing.status,
          workDescription: dto.workDescription !== undefined ? dto.workDescription : existing.workDescription,
          technicianRemarks: dto.technicianRemarks !== undefined ? dto.technicianRemarks : existing.technicianRemarks,
          sparePartsUsed: dto.sparePartsUsed !== undefined ? dto.sparePartsUsed : existing.sparePartsUsed,
          serviceReport: dto.serviceReport !== undefined ? dto.serviceReport : existing.serviceReport,
          completedDate: becomingCompleted ? new Date() : existing.completedDate,
        },
      });
    });
  }

  async remove(companyId: string, visitId: string) {
    await this.findOne(companyId, visitId);
    return this.prisma.amcVisit.delete({ where: { id: visitId } });
  }
}
