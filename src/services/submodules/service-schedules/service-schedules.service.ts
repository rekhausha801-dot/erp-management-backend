import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../../../prisma/prisma.service';
import { generateCode } from '../../../common/utils/code-generator.util';

export class CreateServiceScheduleDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  workOrderId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employeeId?: string;

  @ApiProperty({ example: '2026-12-05' })
  @IsDateString()
  @IsNotEmpty()
  scheduledDate: string;

  @ApiProperty({ example: '10:00' })
  @IsString()
  @IsNotEmpty()
  startTime: string;

  @ApiProperty({ example: '12:00' })
  @IsString()
  @IsNotEmpty()
  endTime: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceLocation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  priority?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instructions?: string;
}

export class RescheduleServiceDto {
  @ApiProperty({ example: '2026-12-06' })
  @IsDateString()
  @IsNotEmpty()
  scheduledDate: string;

  @ApiProperty({ example: '14:00' })
  @IsString()
  @IsNotEmpty()
  startTime: string;

  @ApiProperty({ example: '16:00' })
  @IsString()
  @IsNotEmpty()
  endTime: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instructions?: string;
}

@Injectable()
export class ServiceSchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  private validateTimeRange(startTime: string, endTime: string) {
    if (startTime >= endTime) {
      throw new BadRequestException('End time must be later than start time');
    }
  }

  private async checkOverlap(
    companyId: string,
    employeeId: string,
    scheduledDate: Date,
    startTime: string,
    endTime: string,
    excludeId?: string,
  ) {
    const existing = await this.prisma.serviceSchedule.findMany({
      where: {
        companyId,
        employeeId,
        scheduledDate,
        status: { notIn: ['Cancelled', 'Completed'] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    const overlap = existing.find(
      (s) => startTime < s.endTime && endTime > s.startTime,
    );
    if (overlap) {
      throw new BadRequestException(
        `Employee already has an overlapping schedule (${overlap.startTime} - ${overlap.endTime})`,
      );
    }
  }

  async create(companyId: string, dto: CreateServiceScheduleDto) {
    this.validateTimeRange(dto.startTime, dto.endTime);

    const workOrder = await this.prisma.workOrder.findFirst({
      where: { id: dto.workOrderId, companyId },
      include: { serviceRequest: true },
    });
    if (!workOrder) {
      throw new NotFoundException('Work Order not found');
    }

    const employeeId = dto.employeeId || workOrder.employeeId;
    if (!employeeId) {
      throw new BadRequestException('Work Order must have an assigned employee before scheduling');
    }

    const scheduledDate = new Date(dto.scheduledDate);
    await this.checkOverlap(companyId, employeeId, scheduledDate, dto.startTime, dto.endTime);

    return this.prisma.serviceSchedule.create({
      data: {
        companyId,
        scheduleNumber: generateCode('SCH'),
        workOrderId: workOrder.id,
        employeeId,
        serviceOrderNumber: workOrder.orderNumber,
        customerName: workOrder.customerSite || 'Customer',
        customerContact: '-',
        serviceType: workOrder.description,
        scheduledDate,
        startTime: dto.startTime,
        endTime: dto.endTime,
        serviceLocation: dto.serviceLocation || workOrder.notes || workOrder.customerSite,
        priority: dto.priority || workOrder.priority || 'MEDIUM',
        instructions: dto.instructions,
        status: 'Scheduled',
      },
      include: { workOrder: true },
    });
  }

  async findAll(companyId: string) {
    return this.prisma.serviceSchedule.findMany({
      where: { companyId },
      orderBy: { scheduledDate: 'asc' },
      include: { workOrder: true },
    });
  }

  async getDashboardSummary(companyId: string) {
    const schedules = await this.prisma.serviceSchedule.findMany({
      where: { companyId },
      select: { status: true },
    });
    return {
      totalSchedules: schedules.length,
      completed: schedules.filter((s) => s.status === 'Completed').length,
      upcoming: schedules.filter((s) => s.status === 'Scheduled' || s.status === 'Rescheduled').length,
      cancelled: schedules.filter((s) => s.status === 'Cancelled').length,
    };
  }

  async getCalendar(companyId: string) {
    return this.prisma.serviceSchedule.findMany({
      where: { companyId, status: { not: 'Cancelled' } },
      orderBy: [{ scheduledDate: 'asc' }, { startTime: 'asc' }],
      include: { workOrder: true },
    });
  }

  async findMySchedule(companyId: string, userId: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { companyId, userId },
    });
    if (!employee) {
      throw new ForbiddenException('No employee profile linked to this user');
    }
    return this.prisma.serviceSchedule.findMany({
      where: { companyId, employeeId: employee.id },
      orderBy: { scheduledDate: 'asc' },
      include: { workOrder: true },
    });
  }

  async findOne(companyId: string, id: string) {
    const item = await this.prisma.serviceSchedule.findFirst({
      where: { id, companyId },
      include: { workOrder: true },
    });
    if (!item) {
      throw new NotFoundException('Service schedule not found');
    }
    return item;
  }

  async update(companyId: string, id: string, dto: Partial<CreateServiceScheduleDto>) {
    const existing = await this.findOne(companyId, id);
    const startTime = dto.startTime ?? existing.startTime;
    const endTime = dto.endTime ?? existing.endTime;
    this.validateTimeRange(startTime, endTime);

    const scheduledDate = dto.scheduledDate ? new Date(dto.scheduledDate) : existing.scheduledDate;
    await this.checkOverlap(companyId, existing.employeeId, scheduledDate, startTime, endTime, id);

    return this.prisma.serviceSchedule.update({
      where: { id },
      data: {
        scheduledDate,
        startTime,
        endTime,
        serviceLocation: dto.serviceLocation ?? existing.serviceLocation,
        priority: dto.priority ?? existing.priority,
        instructions: dto.instructions ?? existing.instructions,
      },
    });
  }

  async reschedule(companyId: string, id: string, dto: RescheduleServiceDto, changedBy?: string) {
    const existing = await this.findOne(companyId, id);
    this.validateTimeRange(dto.startTime, dto.endTime);
    const scheduledDate = new Date(dto.scheduledDate);
    await this.checkOverlap(companyId, existing.employeeId, scheduledDate, dto.startTime, dto.endTime, id);

    return this.prisma.$transaction(async (tx) => {
      await tx.scheduleHistory.create({
        data: {
          scheduleId: existing.id,
          previousDate: existing.scheduledDate,
          previousStartTime: existing.startTime,
          previousEndTime: existing.endTime,
          newDate: scheduledDate,
          newStartTime: dto.startTime,
          newEndTime: dto.endTime,
          reason: dto.instructions || 'Rescheduled by Admin',
          changedBy,
        },
      });
      return tx.serviceSchedule.update({
        where: { id },
        data: {
          scheduledDate,
          startTime: dto.startTime,
          endTime: dto.endTime,
          instructions: dto.instructions ?? existing.instructions,
          status: 'Rescheduled',
        },
      });
    });
  }

  async getAvailability(companyId: string, dateStr?: string) {
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const employees = await this.prisma.employee.findMany({
      where: { companyId, isActive: true },
      select: { id: true, firstName: true, lastName: true, employeeCode: true },
    });
    const schedules = await this.prisma.serviceSchedule.findMany({
      where: { companyId, scheduledDate: targetDate, status: { notIn: ['Cancelled', 'Completed'] } },
    });
    return employees.map((emp) => {
      const empSchedules = schedules.filter((s) => s.employeeId === emp.id);
      return {
        employeeId: emp.id,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeCode,
        assignedWorkCount: empSchedules.length,
        existingSchedules: empSchedules,
        availabilityStatus: empSchedules.length === 0 ? 'Available' : 'Busy',
      };
    });
  }

  async getUpcoming(companyId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.prisma.serviceSchedule.findMany({
      where: { companyId, scheduledDate: { gte: today }, status: { notIn: ['Cancelled', 'Completed'] } },
      orderBy: [{ scheduledDate: 'asc' }, { startTime: 'asc' }],
      include: { workOrder: true },
    });
  }

  async getOverdue(companyId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.prisma.serviceSchedule.findMany({
      where: { companyId, scheduledDate: { lt: today }, status: { notIn: ['Cancelled', 'Completed'] } },
      orderBy: [{ scheduledDate: 'asc' }, { startTime: 'asc' }],
      include: { workOrder: true },
    });
  }

  async getHistory(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.scheduleHistory.findMany({
      where: { scheduleId: id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancel(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.serviceSchedule.update({
      where: { id },
      data: { status: 'Cancelled' },
    });
  }
}
