import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Priority, Prisma, ServiceStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  buildPaginatedResponse,
  buildPaginationQuery,
} from '../../../common/utils/pagination.util';

@Injectable()
export class ServiceRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  private async generateRequestNumber(companyId: string): Promise<string> {
    const count = await this.prisma.serviceRequest.count({ where: { companyId } });
    return `SR-${String(count + 1).padStart(4, '0')}`;
  }

  async getDashboardStats(companyId: string) {
    const [total, pending, underReview, approved, rejected] = await Promise.all([
      this.prisma.serviceRequest.count({ where: { companyId } }),
      this.prisma.serviceRequest.count({ where: { companyId, queueStatus: 'PENDING' } }),
      this.prisma.serviceRequest.count({ where: { companyId, queueStatus: 'UNDER_REVIEW' } }),
      this.prisma.serviceRequest.count({ where: { companyId, queueStatus: 'APPROVED' } }),
      this.prisma.serviceRequest.count({ where: { companyId, queueStatus: 'REJECTED' } }),
    ]);

    return { total, pending, underReview, approved, rejected };
  }

  async create(companyId: string, dto: any, userId?: string) {
    const requestNumber = await this.generateRequestNumber(companyId);
    const priorityMap: Record<string, Priority> = {
      LOW: Priority.LOW,
      MEDIUM: Priority.MEDIUM,
      HIGH: Priority.HIGH,
      URGENT: Priority.CRITICAL,
      CRITICAL: Priority.CRITICAL,
    };
    const priority = priorityMap[String(dto.priority || 'MEDIUM').toUpperCase()] || Priority.MEDIUM;

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.serviceRequest.create({
        data: {
          companyId,
          customerId: dto.customerId || undefined,
          serviceCategoryId: dto.serviceCategoryId || undefined,
          requestNumber,
          requestDate: dto.requestDate ? new Date(dto.requestDate) : new Date(),
          requiredDate: dto.preferredDate
            ? new Date(dto.preferredDate)
            : dto.requiredDate
            ? new Date(dto.requiredDate)
            : undefined,
          status: ServiceStatus.OPEN,
          queueStatus: 'PENDING',
          priority,
          description: dto.problemDescription || dto.description || 'Service Request',
          location: dto.serviceLocation || dto.location,
          customerName: dto.customerName,
          companyName: dto.companyName || dto.customerName,
          contactPerson: dto.contactPerson || dto.customerName,
          phoneNumber: dto.phone || dto.phoneNumber,
          email: dto.email,
          serviceType: dto.serviceType,
          equipmentName: dto.equipmentName,
          serialNumber: dto.serialNumber,
          preferredTime: dto.preferredTime || '10:00 AM',
          requestSource: dto.requestSource || 'ADMIN_PORTAL',
          submittedBy: dto.submittedBy || 'Office Staff',
          assignedToName: dto.assignedTo || 'Not Assigned',
          internalNotes: dto.internalNotes,
          notes: dto.notes,
        },
        include: { customer: true, serviceCategory: true, histories: true },
      });

      await tx.serviceRequestHistory.create({
        data: {
          serviceRequestId: created.id,
          previousStatus: null,
          newStatus: 'PENDING',
          changedBy: userId || 'System',
          remarks: 'Service request submitted',
        },
      });

      return created;
    });
  }

  async findAll(companyId: string, query: any) {
    const { skip, take, page, limit, orderBy } = buildPaginationQuery(query);
    const where: Prisma.ServiceRequestWhereInput = {
      companyId,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.serviceType && query.serviceType !== 'All'
        ? { serviceType: { equals: query.serviceType, mode: 'insensitive' } }
        : {}),
      ...(query.queueStatus && query.queueStatus !== 'All'
        ? { queueStatus: query.queueStatus }
        : {}),
      ...(query.priority && query.priority !== 'All'
        ? {
            priority:
              String(query.priority).toUpperCase() === 'URGENT'
                ? Priority.CRITICAL
                : (String(query.priority).toUpperCase() as Priority),
          }
        : {}),
      ...(query.requestDate
        ? { requestDate: new Date(query.requestDate) }
        : {}),
      ...(query.search
        ? {
            OR: [
              { requestNumber: { contains: query.search, mode: 'insensitive' } },
              { customerName: { contains: query.search, mode: 'insensitive' } },
              { companyName: { contains: query.search, mode: 'insensitive' } },
              { phoneNumber: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        skip,
        take,
        orderBy: orderBy || { createdAt: 'desc' },
        include: {
          customer: true,
          serviceCategory: true,
          sla: true,
          histories: { orderBy: { createdAt: 'desc' } },
          serviceAssignments: { include: { employee: true } },
        },
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);

    return buildPaginatedResponse(items, total, page, limit);
  }

  async findOne(companyId: string, id: string) {
    const request = await this.prisma.serviceRequest.findFirst({
      where: { id, companyId },
      include: {
        customer: true,
        serviceCategory: true,
        sla: true,
        histories: { orderBy: { createdAt: 'desc' } },
        serviceAssignments: { include: { employee: true } },
        workOrders: true,
        serviceCompletions: true,
      },
    });
    if (!request) {
      throw new NotFoundException('Service request not found');
    }
    return request;
  }

  async update(companyId: string, id: string, dto: any) {
    await this.findOne(companyId, id);
    const priorityMap: Record<string, Priority> = {
      LOW: Priority.LOW,
      MEDIUM: Priority.MEDIUM,
      HIGH: Priority.HIGH,
      URGENT: Priority.CRITICAL,
      CRITICAL: Priority.CRITICAL,
    };

    return this.prisma.serviceRequest.update({
      where: { id },
      data: {
        customerName: dto.customerName,
        companyName: dto.companyName,
        phoneNumber: dto.phone || dto.phoneNumber,
        email: dto.email,
        serviceType: dto.serviceType,
        location: dto.serviceLocation || dto.location,
        equipmentName: dto.equipmentName,
        serialNumber: dto.serialNumber,
        description: dto.problemDescription || dto.description,
        priority: dto.priority
          ? priorityMap[String(dto.priority).toUpperCase()] || undefined
          : undefined,
        requiredDate: dto.preferredDate ? new Date(dto.preferredDate) : undefined,
        assignedToName: dto.assignedTo ?? dto.assignedToName,
        internalNotes: dto.internalNotes,
      },
      include: { customer: true, serviceCategory: true, histories: true },
    });
  }

  async approve(companyId: string, id: string, userId?: string, comments?: string) {
    const req = await this.findOne(companyId, id);
    if (req.queueStatus === 'APPROVED' || req.queueStatus === 'CONVERTED_TO_TICKET') {
      throw new BadRequestException('Service request is already approved');
    }
    if (req.queueStatus === 'REJECTED') {
      throw new BadRequestException('Rejected request cannot be approved');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.update({
        where: { id },
        data: {
          queueStatus: 'APPROVED',
          status: ServiceStatus.IN_PROGRESS,
        },
      });
      await tx.serviceRequestHistory.create({
        data: {
          serviceRequestId: id,
          previousStatus: req.queueStatus,
          newStatus: 'APPROVED',
          changedBy: userId || 'Admin',
          remarks: comments || 'Approved by Admin',
        },
      });
      return updated;
    });
  }

  async reject(companyId: string, id: string, rejectionReason: string, userId?: string) {
    if (!rejectionReason || !rejectionReason.trim()) {
      throw new BadRequestException('Rejection reason is mandatory');
    }
    const req = await this.findOne(companyId, id);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.update({
        where: { id },
        data: {
          queueStatus: 'REJECTED',
          status: ServiceStatus.CANCELLED,
          rejectionReason: rejectionReason.trim(),
        },
      });
      await tx.serviceRequestHistory.create({
        data: {
          serviceRequestId: id,
          previousStatus: req.queueStatus,
          newStatus: 'REJECTED',
          changedBy: userId || 'Admin',
          remarks: rejectionReason.trim(),
        },
      });
      return updated;
    });
  }

  async requestMoreInfo(companyId: string, id: string, message: string, userId?: string) {
    if (!message || !message.trim()) {
      throw new BadRequestException('Message is required');
    }
    const req = await this.findOne(companyId, id);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.update({
        where: { id },
        data: {
          queueStatus: 'MORE_INFO_REQUIRED',
          moreInfoMessage: message.trim(),
        },
      });
      await tx.serviceRequestHistory.create({
        data: {
          serviceRequestId: id,
          previousStatus: req.queueStatus,
          newStatus: 'MORE_INFO_REQUIRED',
          changedBy: userId || 'Admin',
          remarks: message.trim(),
        },
      });
      return updated;
    });
  }

  async getHistory(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.serviceRequestHistory.findMany({
      where: { serviceRequestId: id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateStatus(companyId: string, id: string, status: ServiceStatus) {
    await this.findOne(companyId, id);
    return this.prisma.serviceRequest.update({
      where: { id },
      data: {
        status,
        closedAt: status === ServiceStatus.COMPLETED ? new Date() : undefined,
      },
    });
  }
}
