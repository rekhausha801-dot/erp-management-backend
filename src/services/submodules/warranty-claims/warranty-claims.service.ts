import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class WarrantyClaimsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(companyId: string, query?: { status?: string; search?: string }) {
    const where: any = { companyId };
    if (query?.status && query.status !== 'ALL') {
      where.status = query.status;
    }
    if (query?.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { claimNumber: { contains: s, mode: 'insensitive' } },
        { customerName: { contains: s, mode: 'insensitive' } },
        { productName: { contains: s, mode: 'insensitive' } },
        { productSerial: { contains: s, mode: 'insensitive' } },
      ];
    }

    return this.prisma.warrantyClaim.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { history: { orderBy: { updatedAt: 'desc' } } },
    });
  }

  async findOne(companyId: string, id: string) {
    const claim = await this.prisma.warrantyClaim.findFirst({
      where: { id, companyId },
      include: { history: { orderBy: { updatedAt: 'desc' } } },
    });
    if (!claim) throw new NotFoundException('Warranty claim not found');
    return claim;
  }

  async create(companyId: string, userId: string, dto: any) {
    const count = await this.prisma.warrantyClaim.count({ where: { companyId } });
    const claimNumber = dto.claimNumber || `WAR-CLAIM-${501 + count}`;

    const claimDate = dto.claimDate ? new Date(dto.claimDate) : new Date();
    const expiryDate = dto.warrantyExpiryDate ? new Date(dto.warrantyExpiryDate) : null;
    const isExpired = expiryDate ? expiryDate < claimDate : false;
    const warrantyStatus = isExpired ? 'EXPIRED' : (dto.warrantyStatus || 'ACTIVE');

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.warrantyClaim.create({
        data: {
          companyId,
          claimNumber,
          customerId: dto.customerId || null,
          customerName: dto.customerName,
          customerPhone: dto.customerPhone || null,
          customerEmail: dto.customerEmail || null,
          serviceOrderId: dto.serviceOrderId || null,
          workOrderId: dto.workOrderId || null,
          technicianId: dto.technicianId || null,
          technicianName: dto.technicianName || null,
          productName: dto.productName,
          productCategory: dto.productCategory || null,
          productSerial: dto.productSerial || 'SN-GEN-001',
          warrantyId: dto.warrantyId || null,
          warrantyStartDate: dto.warrantyStartDate ? new Date(dto.warrantyStartDate) : null,
          warrantyExpiryDate: expiryDate,
          warrantyDuration: dto.warrantyDuration || null,
          warrantyType: dto.warrantyType || null,
          warrantyStatus,
          defectCategory: dto.defectCategory || 'Component Breakdown',
          defectDescription: dto.defectDescription || dto.description || null,
          claimDate,
          customerComplaint: dto.customerComplaint || null,
          productImages: Array.isArray(dto.productImages) ? dto.productImages : [],
          invoiceProof: dto.invoiceProof || null,
          remarks: dto.remarks || null,
          status: dto.status || 'SUBMITTED',
        },
      });

      await tx.warrantyClaimHistory.create({
        data: {
          warrantyClaimId: created.id,
          status: created.status,
          updatedBy: userId || 'Admin',
          remarks: dto.remarks || 'Warranty claim submitted.',
        },
      });

      return created;
    });
  }

  async update(companyId: string, id: string, dto: any) {
    await this.findOne(companyId, id);
    return this.prisma.warrantyClaim.update({
      where: { id },
      data: {
        productName: dto.productName,
        productCategory: dto.productCategory,
        productSerial: dto.productSerial,
        defectCategory: dto.defectCategory,
        defectDescription: dto.defectDescription,
        remarks: dto.remarks,
        inspectionRemarks: dto.inspectionRemarks,
      },
    });
  }

  async updateStatus(companyId: string, id: string, userId: string, dto: { status: string; remarks?: string }) {
    await this.findOne(companyId, id);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.warrantyClaim.update({
        where: { id },
        data: {
          status: dto.status,
          inspectionRemarks: dto.remarks ?? undefined,
        },
      });
      await tx.warrantyClaimHistory.create({
        data: {
          warrantyClaimId: id,
          status: dto.status,
          updatedBy: userId || 'Admin',
          remarks: dto.remarks || `Status updated to ${dto.status}`,
        },
      });
      return updated;
    });
  }

  async approve(companyId: string, id: string, userId: string, dto?: { remarks?: string }) {
    const claim = await this.findOne(companyId, id);
    if (claim.warrantyStatus === 'EXPIRED') {
      throw new BadRequestException('Cannot approve claim with an expired warranty.');
    }
    return this.updateStatus(companyId, id, userId, {
      status: 'APPROVED',
      remarks: dto?.remarks || 'Warranty claim approved.',
    });
  }

  async reject(companyId: string, id: string, userId: string, dto?: { remarks?: string }) {
    return this.updateStatus(companyId, id, userId, {
      status: 'REJECTED',
      remarks: dto?.remarks || 'Warranty claim rejected.',
    });
  }

  async assignTechnician(
    companyId: string,
    id: string,
    userId: string,
    dto: { technicianId: string; technicianName?: string; createWorkOrder?: boolean; remarks?: string },
  ) {
    const claim = await this.findOne(companyId, id);
    return this.prisma.$transaction(async (tx) => {
      let workOrderId = claim.workOrderId;
      if (dto.createWorkOrder && !workOrderId) {
        const woCount = await tx.workOrder.count({ where: { companyId } });
        const wo = await tx.workOrder.create({
          data: {
            companyId,
            orderNumber: `WO-WAR-${1001 + woCount}`,
            orderDate: new Date(),
            description: `Warranty Repair: ${claim.productName} (${claim.defectCategory})`,
            customerSite: claim.customerName,
            employeeId: dto.technicianId,
            priority: 'HIGH',
            status: 'ASSIGNED',
            progress: 0,
          },
        });
        workOrderId = wo.id;
      }

      const updated = await tx.warrantyClaim.update({
        where: { id },
        data: {
          technicianId: dto.technicianId,
          technicianName: dto.technicianName || null,
          workOrderId,
          status: 'REPAIR_IN_PROGRESS',
        },
      });

      await tx.warrantyClaimHistory.create({
        data: {
          warrantyClaimId: id,
          status: 'REPAIR_IN_PROGRESS',
          updatedBy: userId || 'Admin',
          remarks: dto.remarks || `Assigned technician ${dto.technicianName || dto.technicianId}`,
        },
      });

      return updated;
    });
  }

  async getHistory(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.warrantyClaimHistory.findMany({
      where: { warrantyClaimId: id },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getDashboardSummary(companyId: string) {
    const claims = await this.prisma.warrantyClaim.findMany({
      where: { companyId },
      select: { status: true },
    });
    const summary: Record<string, number> = {
      TOTAL: claims.length,
      SUBMITTED: 0,
      UNDER_INSPECTION: 0,
      APPROVED: 0,
      REJECTED: 0,
      PARTS_REQUESTED: 0,
      REPAIR_IN_PROGRESS: 0,
      DISPATCHED: 0,
      COMPLETED: 0,
    };
    for (const c of claims) {
      summary[c.status] = (summary[c.status] || 0) + 1;
    }
    return summary;
  }
}
