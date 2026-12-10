import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompanyEventAudience,
  CompanyEventStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCompanyEventDto,
  QueryCompanyEventDto,
  UpdateCompanyEventDto,
} from './dto/company-calendar.dto';

@Injectable()
export class CompanyCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  private computeStatus(
    startDate: Date,
    endDate: Date,
    explicitStatus?: CompanyEventStatus,
  ): CompanyEventStatus {
    if (explicitStatus === CompanyEventStatus.CANCELLED) {
      return CompanyEventStatus.CANCELLED;
    }
    if (explicitStatus === CompanyEventStatus.COMPLETED) {
      return CompanyEventStatus.COMPLETED;
    }
    const now = new Date();
    if (now > endDate) return CompanyEventStatus.COMPLETED;
    if (now >= startDate && now <= endDate) return CompanyEventStatus.ONGOING;
    return explicitStatus ?? CompanyEventStatus.UPCOMING;
  }

  private async resolveTargetEmployees(
    companyId: string,
    audience: CompanyEventAudience,
    departmentId?: string,
    employeeIds?: string[],
  ): Promise<{ id: string; userId: string | null }[]> {
    if (audience === CompanyEventAudience.SELECTED_EMPLOYEES) {
      if (!employeeIds || employeeIds.length === 0) return [];
      return this.prisma.employee.findMany({
        where: { companyId, isActive: true, id: { in: employeeIds } },
        select: { id: true, userId: true },
      });
    }
    if (audience === CompanyEventAudience.SPECIFIC_DEPARTMENT) {
      if (!departmentId) return [];
      return this.prisma.employee.findMany({
        where: { companyId, isActive: true, departmentId },
        select: { id: true, userId: true },
      });
    }
    return this.prisma.employee.findMany({
      where: { companyId, isActive: true },
      select: { id: true, userId: true },
    });
  }

  private async notifyEmployees(
    companyId: string,
    actorUserId: string,
    event: { id: string; eventName: string; startDate: Date; description?: string | null },
    employees: { id: string; userId: string | null }[],
    titlePrefix: string,
  ) {
    const userIds = Array.from(
      new Set(employees.map((e) => e.userId).filter((id): id is string => Boolean(id))),
    );
    if (userIds.length === 0) return;

    await this.prisma.notification.createMany({
      data: userIds.map((recipientId) => ({
        companyId,
        senderId: actorUserId,
        recipientId,
        title: `${titlePrefix}: ${event.eventName}`,
        message: `${event.eventName} on ${event.startDate.toISOString().split('T')[0]}${
          event.description ? ` - ${event.description}` : ''
        }`,
        type: 'COMPANY_CALENDAR',
        referenceType: 'COMPANY_EVENT',
        referenceId: event.id,
      })),
    });
  }

  async create(companyId: string, userId: string, dto: CreateCompanyEventDto) {
    const eventCode = dto.eventCode?.trim() || `EVT-${Date.now()}`;
    const existing = await this.prisma.companyEvent.findUnique({
      where: { companyId_eventCode: { companyId, eventCode } },
    });
    if (existing) {
      throw new ConflictException(`Event code "${eventCode}" already exists.`);
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    const audience = dto.targetAudience ?? CompanyEventAudience.ALL_EMPLOYEES;
    const status = this.computeStatus(startDate, endDate, dto.status);

    const targetEmployees = await this.resolveTargetEmployees(
      companyId,
      audience,
      dto.departmentId,
      dto.employeeIds,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const event = await tx.companyEvent.create({
        data: {
          companyId,
          eventCode,
          eventName: dto.eventName.trim(),
          description: dto.description?.trim() || null,
          category: dto.category,
          startDate,
          endDate,
          startTime: dto.startTime || null,
          endTime: dto.endTime || null,
          location: dto.location || null,
          organizerId: dto.organizerId || userId,
          targetAudience: audience,
          departmentId: dto.departmentId || null,
          priority: dto.priority || 'MEDIUM',
          status,
          createdBy: userId,
          updatedBy: userId,
        },
      });

      if (targetEmployees.length > 0) {
        await tx.eventEmployee.createMany({
          data: targetEmployees.map((emp) => ({
            eventId: event.id,
            employeeId: emp.id,
            companyId,
          })),
          skipDuplicates: true,
        });
      }

      return event;
    });

    await this.notifyEmployees(companyId, userId, created, targetEmployees, 'New Company Event');
    return created;
  }

  private buildWhere(companyId: string, query: QueryCompanyEventDto): Prisma.CompanyEventWhereInput {
    const where: Prisma.CompanyEventWhereInput = { companyId };
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { eventCode: { contains: s, mode: 'insensitive' } },
        { eventName: { contains: s, mode: 'insensitive' } },
        { location: { contains: s, mode: 'insensitive' } },
      ];
    }
    if (query.category) where.category = query.category;
    if (query.status) where.status = query.status;

    if (query.thisMonth) {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      where.startDate = { gte: start, lte: end };
    } else if (query.fromDate || query.toDate) {
      where.startDate = {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
      };
    }

    return where;
  }

  async findAll(companyId: string, query: QueryCompanyEventDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const where = this.buildWhere(companyId, query);

    const allowedSort = new Set(['eventCode', 'eventName', 'category', 'status', 'startDate', 'createdAt']);
    const sortBy = allowedSort.has(query.sortBy || '') ? query.sortBy! : 'startDate';
    const sortOrder = query.sortOrder === 'desc' ? 'desc' : 'asc';

    const [items, total] = await Promise.all([
      this.prisma.companyEvent.findMany({
        where,
        include: { assignedEmployees: { select: { employeeId: true } } },
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.companyEvent.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getDashboardSummary(companyId: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const [totalEvents, upcomingEvents, thisMonthEvents, completedEvents] = await Promise.all([
      this.prisma.companyEvent.count({ where: { companyId } }),
      this.prisma.companyEvent.count({
        where: { companyId, status: { in: [CompanyEventStatus.UPCOMING, CompanyEventStatus.ONGOING] } },
      }),
      this.prisma.companyEvent.count({
        where: { companyId, startDate: { gte: startOfMonth, lte: endOfMonth } },
      }),
      this.prisma.companyEvent.count({
        where: { companyId, status: CompanyEventStatus.COMPLETED },
      }),
    ]);

    return { totalEvents, upcomingEvents, thisMonthEvents, completedEvents };
  }

  async findOne(companyId: string, id: string) {
    const event = await this.prisma.companyEvent.findFirst({
      where: { id, companyId },
      include: { assignedEmployees: true },
    });
    if (!event) throw new NotFoundException('Company event not found.');
    return event;
  }

  async update(companyId: string, id: string, userId: string, dto: UpdateCompanyEventDto) {
    const existing = await this.findOne(companyId, id);

    const startDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    const audience = dto.targetAudience ?? existing.targetAudience;
    const status = dto.status ?? this.computeStatus(startDate, endDate, existing.status);

    const targetEmployees = await this.resolveTargetEmployees(
      companyId,
      audience,
      dto.departmentId ?? existing.departmentId ?? undefined,
      dto.employeeIds,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const ev = await tx.companyEvent.update({
        where: { id },
        data: {
          ...(dto.eventName !== undefined ? { eventName: dto.eventName.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
          startDate,
          endDate,
          ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
          ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
          ...(dto.location !== undefined ? { location: dto.location } : {}),
          targetAudience: audience,
          ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          status,
          updatedBy: userId,
        },
      });

      if (dto.targetAudience !== undefined || dto.departmentId !== undefined || dto.employeeIds !== undefined) {
        await tx.eventEmployee.deleteMany({ where: { eventId: id } });
        if (targetEmployees.length > 0) {
          await tx.eventEmployee.createMany({
            data: targetEmployees.map((emp) => ({
              eventId: id,
              employeeId: emp.id,
              companyId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return ev;
    });

    const prefix =
      status === CompanyEventStatus.CANCELLED ? 'Event Cancelled' : 'Event Updated';
    await this.notifyEmployees(companyId, userId, updated, targetEmployees, prefix);

    return updated;
  }

  async remove(companyId: string, id: string) {
    await this.findOne(companyId, id);
    await this.prisma.companyEvent.delete({ where: { id } });
    return { deleted: true, id };
  }

  async exportEvents(
    companyId: string,
    query: QueryCompanyEventDto,
    format: 'CSV' | 'PDF' = 'CSV',
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    const where = this.buildWhere(companyId, query);
    const rows = await this.prisma.companyEvent.findMany({
      where,
      orderBy: { startDate: 'asc' },
    });

    if (format === 'PDF') {
      const lines = [
        'Company Calendar Events Report',
        `Total Events: ${rows.length}`,
        ...rows.slice(0, 40).map((r) => `${r.eventCode} | ${r.eventName} | ${r.category} | ${r.status} | ${r.startDate.toISOString().split('T')[0]}`),
      ];
      const stream = ['BT', '/F1 10 Tf', '40 760 Td', '14 TL', ...lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`), 'ET'].join('\n');
      const pdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000500 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n570\n%%EOF`;
      return { buffer: Buffer.from(pdf, 'utf-8'), contentType: 'application/pdf', fileName: 'company-calendar.pdf' };
    }

    const header = ['Event Code', 'Event Name', 'Category', 'Status', 'Start Date', 'Location'].join(',');
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvLines = rows.map((r) =>
      [esc(r.eventCode), esc(r.eventName), esc(r.category), esc(r.status), esc(r.startDate.toISOString().split('T')[0]), esc(r.location)].join(','),
    );
    return {
      buffer: Buffer.from([header, ...csvLines].join('\r\n'), 'utf-8'),
      contentType: 'text/csv; charset=utf-8',
      fileName: 'company-calendar.csv',
    };
  }

  // Employee-scoped queries
  private async getEmployeeContext(companyId: string, userId: string) {
    return this.prisma.employee.findFirst({
      where: { companyId, userId, isActive: true },
      select: { id: true, departmentId: true },
    });
  }

  private buildEmployeeAudienceWhere(
    companyId: string,
    employee: { id: string; departmentId: string | null } | null,
  ): Prisma.CompanyEventWhereInput {
    const audienceOr: Prisma.CompanyEventWhereInput[] = [
      { targetAudience: CompanyEventAudience.ALL_EMPLOYEES },
    ];
    if (employee?.departmentId) {
      audienceOr.push({
        targetAudience: CompanyEventAudience.SPECIFIC_DEPARTMENT,
        departmentId: employee.departmentId,
      });
    }
    if (employee?.id) {
      audienceOr.push({
        assignedEmployees: { some: { employeeId: employee.id } },
      });
    }
    return {
      companyId,
      OR: audienceOr,
    };
  }

  async getEmployeeEvents(companyId: string, userId: string, query: QueryCompanyEventDto) {
    const employee = await this.getEmployeeContext(companyId, userId);
    const audienceWhere = this.buildEmployeeAudienceWhere(companyId, employee);
    const filterWhere = this.buildWhere(companyId, query);

    const where: Prisma.CompanyEventWhereInput = {
      AND: [audienceWhere, filterWhere],
    };

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.companyEvent.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startDate: 'asc' },
      }),
      this.prisma.companyEvent.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getEmployeeUpcoming(companyId: string, userId: string) {
    const employee = await this.getEmployeeContext(companyId, userId);
    const audienceWhere = this.buildEmployeeAudienceWhere(companyId, employee);
    return this.prisma.companyEvent.findMany({
      where: {
        ...audienceWhere,
        status: { in: [CompanyEventStatus.UPCOMING, CompanyEventStatus.ONGOING] },
      },
      orderBy: { startDate: 'asc' },
      take: 20,
    });
  }

  async getEmployeeToday(companyId: string, userId: string) {
    const employee = await this.getEmployeeContext(companyId, userId);
    const audienceWhere = this.buildEmployeeAudienceWhere(companyId, employee);
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    return this.prisma.companyEvent.findMany({
      where: {
        ...audienceWhere,
        status: { not: CompanyEventStatus.CANCELLED },
        startDate: { lte: endOfDay },
        endDate: { gte: startOfDay },
      },
      orderBy: { startDate: 'asc' },
    });
  }

  async getEmployeeEventById(companyId: string, userId: string, id: string) {
    const employee = await this.getEmployeeContext(companyId, userId);
    const audienceWhere = this.buildEmployeeAudienceWhere(companyId, employee);
    const event = await this.prisma.companyEvent.findFirst({
      where: { id, ...audienceWhere },
    });
    if (!event) throw new NotFoundException('Event not found or not assigned to you.');
    return event;
  }

  async getEligibleEmployees(companyId: string) {
    return this.prisma.employee.findMany({
      where: { companyId, isActive: true },
      select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true, departmentId: true },
      orderBy: { firstName: 'asc' },
    });
  }

  async getCompanyDepartments(companyId: string) {
    return this.prisma.department.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }
}
