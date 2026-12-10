import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { PrismaService } from '../../../prisma/prisma.service';
import { generateCode } from '../../../common/utils/code-generator.util';

export class CreateTechnicianDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  employeeId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  specialization: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  skills?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  experienceYears?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  certifications?: string;

  @ApiPropertyOptional({ default: 'Available' })
  @IsOptional()
  @IsString()
  status?: string;
}

@Injectable()
export class TechniciansService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateTechnicianDto) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, companyId },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found in this company');
    }

    const existing = await this.prisma.technician.findUnique({
      where: { employeeId: dto.employeeId },
    });
    if (existing) {
      throw new BadRequestException('This employee is already registered as a technician');
    }

    return this.prisma.technician.create({
      data: {
        companyId,
        employeeId: dto.employeeId,
        badgeCode: generateCode('TECH'),
        specialization: dto.specialization,
        skills: dto.skills,
        experienceYears: dto.experienceYears ?? 0,
        certifications: dto.certifications,
        status: dto.status ?? 'Available',
      },
      include: { employee: true },
    });
  }

  async findAll(companyId: string) {
    return this.prisma.technician.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      include: {
        employee: {
          include: {
            department: true,
            designation: true,
            branch: true,
          },
        },
      },
    });
  }

  async getDashboardSummary(companyId: string) {
    const techs = await this.prisma.technician.findMany({
      where: { companyId },
      select: { status: true },
    });
    return {
      totalTechnicians: techs.length,
      available: techs.filter((t) => t.status === 'Available').length,
      onJob: techs.filter((t) => t.status === 'On Job').length,
      onLeave: techs.filter((t) => t.status === 'On Leave').length,
    };
  }

  async findAvailable(companyId: string) {
    return this.prisma.technician.findMany({
      where: { companyId, status: 'Available' },
      include: { employee: true },
    });
  }

  async findOne(companyId: string, id: string) {
    const tech = await this.prisma.technician.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          include: {
            department: true,
            designation: true,
            branch: true,
          },
        },
      },
    });
    if (!tech) {
      throw new NotFoundException('Technician not found');
    }
    const workOrders = await this.prisma.workOrder.findMany({
      where: { companyId, employeeId: tech.employeeId },
      select: { status: true },
    });
    return {
      ...tech,
      performance: {
        totalAssigned: workOrders.length,
        pending: workOrders.filter((w) => w.status === 'PENDING' || w.status === 'ASSIGNED').length,
        inProgress: workOrders.filter((w) => w.status === 'IN_PROGRESS' || w.status === 'ACCEPTED').length,
        completed: workOrders.filter((w) => w.status === 'COMPLETED').length,
        cancelled: workOrders.filter((w) => w.status === 'CANCELLED').length,
      },
    };
  }

  async update(companyId: string, id: string, dto: Partial<CreateTechnicianDto>) {
    await this.findOne(companyId, id);
    return this.prisma.technician.update({
      where: { id },
      data: {
        specialization: dto.specialization,
        skills: dto.skills,
        experienceYears: dto.experienceYears,
        certifications: dto.certifications,
        status: dto.status,
      },
      include: { employee: true },
    });
  }

  async updateStatus(companyId: string, id: string, status: string) {
    await this.findOne(companyId, id);
    return this.prisma.technician.update({
      where: { id },
      data: { status },
    });
  }

  async getWorkOrders(companyId: string, id: string) {
    const tech = await this.findOne(companyId, id);
    return this.prisma.workOrder.findMany({
      where: { companyId, employeeId: tech.employeeId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSchedules(companyId: string, id: string) {
    const tech = await this.findOne(companyId, id);
    return this.prisma.serviceSchedule.findMany({
      where: { companyId, employeeId: tech.employeeId },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  async getDailyReport(companyId: string, dateStr?: string) {
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const [techs, workOrders] = await Promise.all([
      this.prisma.technician.findMany({
        where: { companyId },
        include: { employee: { include: { branch: true, department: true } } },
      }),
      this.prisma.workOrder.findMany({
        where: { companyId, employeeId: { not: null } },
      }),
    ]);

    return techs.map((t) => {
      const orders = workOrders.filter((w) => w.employeeId === t.employeeId);
      const completedToday = orders.filter((w) => {
        if (w.status !== 'COMPLETED') return false;
        const compDate = w.verifiedAt || w.completedDate;
        if (!compDate) return false;
        const d = new Date(compDate);
        return d >= startOfDay && d <= endOfDay;
      }).length;

      return {
        technicianId: t.id,
        badgeCode: t.badgeCode,
        employeeId: t.employeeId,
        technicianName: `${t.employee.firstName} ${t.employee.lastName}`.trim(),
        branch: t.employee.branch?.branchName || '-',
        totalAssigned: orders.length,
        completedTotal: orders.filter((w) => w.status === 'COMPLETED').length,
        todaysCompleted: completedToday,
        inProgress: orders.filter((w) => w.status === 'IN_PROGRESS' || w.status === 'ACCEPTED').length,
        pendingVerification: orders.filter((w) => w.status === 'PENDING_VERIFICATION').length,
      };
    });
  }

  async getDailyPerformance(companyId: string, id: string, dateStr?: string) {
    const tech = await this.findOne(companyId, id);
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const orders = await this.prisma.workOrder.findMany({
      where: { companyId, employeeId: tech.employeeId },
      orderBy: { updatedAt: 'desc' },
    });

    const completedToday = orders.filter((w) => {
      if (w.status !== 'COMPLETED') return false;
      const compDate = w.verifiedAt || w.completedDate;
      if (!compDate) return false;
      const d = new Date(compDate);
      return d >= startOfDay && d <= endOfDay;
    });

    return {
      technician: tech,
      date: startOfDay.toISOString().split('T')[0],
      todaysCompletedCount: completedToday.length,
      completedWorks: completedToday,
      allWorks: orders,
    };
  }
}
