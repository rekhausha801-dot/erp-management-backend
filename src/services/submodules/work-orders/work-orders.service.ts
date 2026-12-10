import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Prisma, Priority, WorkOrderStatus } from '@prisma/client';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { PrismaService } from '../../../prisma/prisma.service';
import { generateCode } from '../../../common/utils/code-generator.util';
import {
  buildPaginatedResponse,
  buildPaginationQuery,
} from '../../../common/utils/pagination.util';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class CreateWorkOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceRequestId?: string;

  @ApiProperty({ example: '2026-11-26' })
  @IsDateString()
  @IsNotEmpty()
  orderDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @ApiPropertyOptional({ enum: Priority, default: Priority.MEDIUM })
  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  estimatedHours?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  laborCost?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  materialCost?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerSite?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  assignedDate?: string;
}

export class AssignWorkOrderDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  employeeId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  assignedDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectWorkOrderDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  rejectionReason: string;
}

export class UpdateWorkProgressDto {
  @ApiProperty({ example: 25 })
  @IsInt()
  @Min(0)
  @Max(100)
  progressPercentage: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  hoursWorked?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  materials?: string;
}

export class SubmitWorkCompletionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  completionDescription: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  partsUsed?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  completionNotes?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  beforePhotos?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  afterPhotos?: string[];
}

export class RequestReworkDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  reworkRemarks: string;
}

@Injectable()
export class WorkOrdersService {
  constructor(private readonly prisma: PrismaService) { }

  async create(companyId: string, dto: CreateWorkOrderDto) {
    const laborCost = dto.laborCost ?? 0;
    const materialCost = dto.materialCost ?? 0;
    const totalCost = laborCost + materialCost;
    const isAssigned = Boolean(dto.employeeId);

    const order = await this.prisma.workOrder.create({
      data: {
        companyId,
        serviceRequestId: dto.serviceRequestId,
        employeeId: dto.employeeId,
        customerSite: dto.customerSite,
        orderNumber: generateCode('WO'),
        orderDate: new Date(dto.orderDate),
        assignedDate: dto.assignedDate
          ? new Date(dto.assignedDate)
          : isAssigned
            ? new Date()
            : undefined,
        scheduledDate: dto.scheduledDate
          ? new Date(dto.scheduledDate)
          : undefined,
        status: isAssigned ? WorkOrderStatus.ASSIGNED : WorkOrderStatus.PENDING,
        progress: 0,
        priority: dto.priority ?? Priority.MEDIUM,
        description: dto.description,
        estimatedHours: dto.estimatedHours,
        laborCost,
        materialCost,
        totalCost,
        notes: dto.notes,
      },
      include: { serviceRequest: true },
    });

    if (dto.employeeId) {
      await this.notifyEmployee(
        companyId,
        dto.employeeId,
        order.id,
        'New Work Order Assigned',
        `You have been assigned Work Order ${order.orderNumber} – ${order.description}.`,
        'WORK_ASSIGNED',
      );
    }

    return order;
  }

  async findAll(companyId: string, query: PaginationDto) {
    const { skip, take, page, limit, orderBy } = buildPaginationQuery(query);
    const where: Prisma.WorkOrderWhereInput = {
      companyId,
      ...(query.search
        ? {
          OR: [
            { orderNumber: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
          ],
        }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.workOrder.findMany({
        where,
        skip,
        take,
        orderBy,
        include: { serviceRequest: true, workProgress: true },
      }),
      this.prisma.workOrder.count({ where }),
    ]);

    return buildPaginatedResponse(items, total, page, limit);
  }

  async findOne(companyId: string, id: string) {
    const order = await this.prisma.workOrder.findFirst({
      where: { id, companyId },
      include: { serviceRequest: true, workProgress: true },
    });
    if (!order) {
      throw new NotFoundException('Work order not found');
    }
    return order;
  }

  async updateStatus(companyId: string, id: string, status: WorkOrderStatus) {
    await this.findOne(companyId, id);
    return this.prisma.workOrder.update({
      where: { id },
      data: {
        status,
        completedDate:
          status === WorkOrderStatus.COMPLETED ? new Date() : undefined,
      },
    });
  }

  private async getEmployeeForUser(companyId: string, userId: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { companyId, userId },
    });
    if (!employee) {
      throw new ForbiddenException('No employee profile linked to this user');
    }
    return employee;
  }

  private async notifyEmployee(
    companyId: string,
    employeeId: string,
    workOrderId: string,
    title: string,
    message: string,
    type: string,
    senderId?: string,
  ) {
    const emp = await this.prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      select: { userId: true },
    });
    if (!emp?.userId) return;
    await this.prisma.notification.create({
      data: {
        companyId,
        senderId,
        recipientId: emp.userId,
        title,
        message,
        type,
        referenceType: 'WORK_ORDER',
        referenceId: workOrderId,
      },
    });
  }

  private async notifyAdmins(
    companyId: string,
    workOrderId: string,
    title: string,
    message: string,
    type: string,
    senderId?: string,
  ) {
    const admins = await this.prisma.userCompany.findMany({
      where: {
        companyId,
        role: { in: ['ADMIN', 'SUPER_ADMIN'] },
      },
      select: { userId: true },
    });
    if (admins.length === 0) return;
    await this.prisma.notification.createMany({
      data: admins.map((a) => ({
        companyId,
        senderId,
        recipientId: a.userId,
        title,
        message,
        type,
        referenceType: 'WORK_ORDER',
        referenceId: workOrderId,
      })),
    });
  }

  async assignWork(companyId: string, id: string, dto: AssignWorkOrderDto, senderId?: string) {
    const order = await this.findOne(companyId, id);
    const updated = await this.prisma.workOrder.update({
      where: { id: order.id },
      data: {
        employeeId: dto.employeeId,
        assignedDate: dto.assignedDate ? new Date(dto.assignedDate) : new Date(),
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : order.scheduledDate,
        notes: dto.notes ?? order.notes,
        status: WorkOrderStatus.ASSIGNED,
        progress: 0,
      },
      include: { serviceRequest: true, workProgress: true },
    });

    await this.notifyEmployee(
      companyId,
      dto.employeeId,
      order.id,
      'New Work Order Assigned',
      `You have been assigned Work Order ${order.orderNumber} – ${order.description}.`,
      'WORK_ASSIGNED',
      senderId,
    );

    return updated;
  }

  async findMyAssignedServices(companyId: string, userId: string) {
    const employee = await this.getEmployeeForUser(companyId, userId);
    return this.prisma.workOrder.findMany({
      where: { companyId, employeeId: employee.id },
      orderBy: { createdAt: 'desc' },
      include: {
        serviceRequest: true,
        workProgress: { orderBy: { createdAt: 'desc' } },
        workCompletions: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  async acceptWork(companyId: string, id: string, userId: string) {
    const employee = await this.getEmployeeForUser(companyId, userId);
    const order = await this.findOne(companyId, id);
    if (order.employeeId !== employee.id) {
      throw new ForbiddenException('You are not assigned to this work order');
    }
    if (order.status !== WorkOrderStatus.ASSIGNED) {
      throw new BadRequestException('Only ASSIGNED work orders can be accepted');
    }

    const updated = await this.prisma.workOrder.update({
      where: { id: order.id },
      data: { status: WorkOrderStatus.ACCEPTED, acceptedAt: new Date() },
    });

    await this.notifyAdmins(
      companyId,
      order.id,
      'Work Order Accepted',
      `${employee.firstName} ${employee.lastName} accepted Work Order ${order.orderNumber} – ${order.description}.`,
      'WORK_ACCEPTED',
      userId,
    );
    return updated;
  }

  async rejectWork(companyId: string, id: string, userId: string, dto: RejectWorkOrderDto) {
    const employee = await this.getEmployeeForUser(companyId, userId);
    const order = await this.findOne(companyId, id);
    if (order.employeeId !== employee.id) {
      throw new ForbiddenException('You are not assigned to this work order');
    }
    if (order.status !== WorkOrderStatus.ASSIGNED && order.status !== WorkOrderStatus.ACCEPTED) {
      throw new BadRequestException('Work order cannot be rejected in its current status');
    }

    const updated = await this.prisma.workOrder.update({
      where: { id: order.id },
      data: {
        status: WorkOrderStatus.REJECTED,
        rejectedAt: new Date(),
        rejectionReason: dto.rejectionReason,
      },
    });

    await this.notifyAdmins(
      companyId,
      order.id,
      'Work Order Rejected',
      `${employee.firstName} ${employee.lastName} rejected Work Order ${order.orderNumber}: ${dto.rejectionReason}`,
      'WORK_REJECTED',
      userId,
    );
    return updated;
  }

  async startWork(companyId: string, id: string, userId: string) {
    const employee = await this.getEmployeeForUser(companyId, userId);
    const order = await this.findOne(companyId, id);
    if (order.employeeId !== employee.id) {
      throw new ForbiddenException('You are not assigned to this work order');
    }
    if (order.status !== WorkOrderStatus.ACCEPTED && order.status !== WorkOrderStatus.REWORK_REQUESTED) {
      throw new BadRequestException('Work order must be ACCEPTED before starting work');
    }

    const updated = await this.prisma.workOrder.update({
      where: { id: order.id },
      data: {
        status: WorkOrderStatus.IN_PROGRESS,
        startedAt: order.startedAt ?? new Date(),
      },
    });

    await this.notifyAdmins(
      companyId,
      order.id,
      'Work Started',
      `${employee.firstName} ${employee.lastName} started work on ${order.orderNumber}.`,
      'WORK_STARTED',
      userId,
    );
    return updated;
  }

  async updateProgress(companyId: string, id: string, userId: string, dto: UpdateWorkProgressDto) {
    const employee = await this.getEmployeeForUser(companyId, userId);
    const order = await this.findOne(companyId, id);
    if (order.employeeId !== employee.id) {
      throw new ForbiddenException('You are not assigned to this work order');
    }
    if (order.status !== WorkOrderStatus.IN_PROGRESS && order.status !== WorkOrderStatus.REWORK_REQUESTED) {
      throw new BadRequestException('Progress can only be updated when work is IN_PROGRESS or REWORK_REQUESTED');
    }
    if (dto.progressPercentage < order.progress) {
      throw new BadRequestException(`Progress cannot decrease below current ${order.progress}%`);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const progressEntry = await tx.workProgress.create({
        data: {
          workOrderId: order.id,
          employeeId: employee.id,
          date: new Date(),
          hoursWorked: dto.hoursWorked ?? 0,
          progressPercentage: dto.progressPercentage,
          description: dto.description,
          materials: dto.materials,
        },
      });
      const updatedOrder = await tx.workOrder.update({
        where: { id: order.id },
        data: {
          progress: dto.progressPercentage,
          status: WorkOrderStatus.IN_PROGRESS,
        },
      });
      return { updatedOrder, progressEntry };
    });

    await this.notifyAdmins(
      companyId,
      order.id,
      'Work Progress Updated',
      `${employee.firstName} ${employee.lastName} updated ${order.orderNumber} progress to ${dto.progressPercentage}%.`,
      'WORK_PROGRESS',
      userId,
    );
    return result;
  }

  async submitCompletion(companyId: string, id: string, userId: string, dto: SubmitWorkCompletionDto) {
    const employee = await this.getEmployeeForUser(companyId, userId);
    const order = await this.findOne(companyId, id);
    if (order.employeeId !== employee.id) {
      throw new ForbiddenException('You are not assigned to this work order');
    }
    if (order.progress < 100) {
      throw new BadRequestException('Progress must be 100% before submitting for completion');
    }
    if (order.status === WorkOrderStatus.PENDING_VERIFICATION || order.status === WorkOrderStatus.COMPLETED) {
      throw new BadRequestException('Completion has already been submitted for this work order');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const completion = await tx.workCompletion.create({
        data: {
          companyId,
          workOrderId: order.id,
          employeeId: employee.id,
          completionDescription: dto.completionDescription,
          partsUsed: dto.partsUsed,
          completionNotes: dto.completionNotes,
          beforePhotos: dto.beforePhotos ?? [],
          afterPhotos: dto.afterPhotos ?? [],
          status: 'PENDING_VERIFICATION',
          submittedAt: new Date(),
        },
      });
      const updatedOrder = await tx.workOrder.update({
        where: { id: order.id },
        data: {
          status: WorkOrderStatus.PENDING_VERIFICATION,
          submittedAt: new Date(),
        },
      });
      return { updatedOrder, completion };
    });

    await this.notifyAdmins(
      companyId,
      order.id,
      'Completion Verification Requested',
      `${employee.firstName} ${employee.lastName} submitted Work Order ${order.orderNumber} for completion verification.`,
      'COMPLETION_SUBMITTED',
      userId,
    );
    return result;
  }

  async getPendingCompletions(companyId: string) {
    return this.prisma.workCompletion.findMany({
      where: { companyId, status: 'PENDING_VERIFICATION' },
      orderBy: { submittedAt: 'desc' },
      include: { workOrder: { include: { serviceRequest: true } } },
    });
  }

  async approveCompletion(companyId: string, completionId: string, adminUserId: string) {
    const completion = await this.prisma.workCompletion.findFirst({
      where: { id: completionId, companyId },
      include: { workOrder: true },
    });
    if (!completion) {
      throw new NotFoundException('Work completion record not found');
    }
    if (completion.status !== 'PENDING_VERIFICATION') {
      throw new BadRequestException('Only PENDING_VERIFICATION completions can be approved');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedCompletion = await tx.workCompletion.update({
        where: { id: completion.id },
        data: {
          status: 'COMPLETED',
          verifiedById: adminUserId,
          verifiedAt: new Date(),
        },
      });
      const updatedOrder = await tx.workOrder.update({
        where: { id: completion.workOrderId },
        data: {
          status: WorkOrderStatus.COMPLETED,
          progress: 100,
          verifiedById: adminUserId,
          verifiedAt: new Date(),
          completedDate: new Date(),
        },
      });
      return { updatedOrder, updatedCompletion };
    });

    await this.notifyEmployee(
      companyId,
      completion.employeeId,
      completion.workOrderId,
      'Work Order Approved',
      `Your completion for Work Order ${completion.workOrder.orderNumber} has been approved.`,
      'COMPLETION_APPROVED',
      adminUserId,
    );
    return result;
  }

  async requestRework(companyId: string, completionId: string, adminUserId: string, dto: RequestReworkDto) {
    const completion = await this.prisma.workCompletion.findFirst({
      where: { id: completionId, companyId },
      include: { workOrder: true },
    });
    if (!completion) {
      throw new NotFoundException('Work completion record not found');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedCompletion = await tx.workCompletion.update({
        where: { id: completion.id },
        data: {
          status: 'REWORK_REQUESTED',
          reworkRemarks: dto.reworkRemarks,
          verifiedById: adminUserId,
          verifiedAt: new Date(),
        },
      });
      const updatedOrder = await tx.workOrder.update({
        where: { id: completion.workOrderId },
        data: {
          status: WorkOrderStatus.REWORK_REQUESTED,
          reworkRemarks: dto.reworkRemarks,
        },
      });
      return { updatedOrder, updatedCompletion };
    });

    await this.notifyEmployee(
      companyId,
      completion.employeeId,
      completion.workOrderId,
      'Rework Requested',
      `Admin requested rework on Work Order ${completion.workOrder.orderNumber}: ${dto.reworkRemarks}`,
      'REWORK_REQUESTED',
      adminUserId,
    );
    return result;
  }

  async getEmployeeTaskOverview(companyId: string) {
    const [employees, workOrders] = await Promise.all([
      this.prisma.employee.findMany({
        where: { companyId, isActive: true },
        include: { department: true },
        orderBy: { firstName: 'asc' },
      }),
      this.prisma.workOrder.findMany({
        where: { companyId, employeeId: { not: null } },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    return employees.map((emp) => {
      const empOrders = workOrders.filter((w) => w.employeeId === emp.id);
      const currentTask = empOrders.find((w) => w.status === WorkOrderStatus.IN_PROGRESS) || null;
      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        department: emp.department?.name || '-',
        totalAssigned: empOrders.length,
        pending: empOrders.filter((w) => w.status === WorkOrderStatus.PENDING || w.status === WorkOrderStatus.ASSIGNED).length,
        accepted: empOrders.filter((w) => w.status === WorkOrderStatus.ACCEPTED).length,
        currentlyWorking: empOrders.filter((w) => w.status === WorkOrderStatus.IN_PROGRESS).length,
        completed: empOrders.filter((w) => w.status === WorkOrderStatus.COMPLETED || w.progress >= 100).length,
        currentWorkOrderId: currentTask?.orderNumber || null,
        currentServiceName: currentTask?.description || null,
        currentCustomer: currentTask?.customerSite || null,
        currentProgress: currentTask?.progress ?? 0,
      };
    });
  }

  async getEmployeeTasks(companyId: string, employeeId: string) {
    return this.prisma.workOrder.findMany({
      where: { companyId, employeeId },
      orderBy: { createdAt: 'desc' },
      include: { serviceRequest: true, workProgress: { orderBy: { createdAt: 'desc' } } },
    });
  }
}
