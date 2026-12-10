import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildPaginatedResponse,
  buildPaginationQuery,
} from '../common/utils/pagination.util';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { AttendanceFilterDto } from './dto/attendance-filter.dto';
import { AttendanceCorrectionDto } from './dto/attendance-correction.dto';

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to resolve Employee from userId and companyId
   */
  async getEmployeeForUser(userId: string, companyId: string) {
    let employee = await this.prisma.employee.findFirst({
      where: { userId, companyId },
      include: {
        department: true,
        designation: true,
      },
    });

    if (!employee) {
      // If no employee is linked via userId directly, find by user's email
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (user?.email) {
        employee = await this.prisma.employee.findFirst({
          where: { email: user.email, companyId },
          include: {
            department: true,
            designation: true,
          },
        });
      }
    }

    if (!employee) {
      // Fallback: search for first employee or create a default service employee profile for this user
      const existingEmployee = await this.prisma.employee.findFirst({
        where: { companyId },
        include: { department: true, designation: true },
      });
      if (existingEmployee) {
        return existingEmployee;
      }

      // If no employee exists at all in this company, create one
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      employee = await this.prisma.employee.create({
        data: {
          companyId,
          userId,
          employeeCode: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
          firstName: user?.firstName || 'Employee',
          lastName: user?.lastName || 'User',
          email: user?.email || `employee-${Date.now()}@example.com`,
          joiningDate: new Date(),
        },
        include: {
          department: true,
          designation: true,
        },
      });
    }

    return employee;
  }

  /**
   * Normalize date to midnight UTC/Local date only (YYYY-MM-DDT00:00:00.000Z)
   */
  private getTodayDate(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  /**
   * Check in for authenticated employee
   */
  async checkIn(userId: string, companyId: string, dto: CheckInDto) {
    const employee = await this.getEmployeeForUser(userId, companyId);
    const today = this.getTodayDate();

    // Check if attendance record already exists for today
    const existing = await this.prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
    });

    if (existing && existing.checkIn) {
      throw new ConflictException('Already checked in for today');
    }

    const now = new Date();

    if (existing) {
      return this.prisma.attendance.update({
        where: { id: existing.id },
        data: {
          checkIn: now,
          status: now.getHours() * 60 + now.getMinutes() > 13 * 60 + 30 ? AttendanceStatus.HALF_DAY : AttendanceStatus.PRESENT,
          isLate: now.getHours() * 60 + now.getMinutes() > 9 * 60 + 40 && now.getHours() * 60 + now.getMinutes() <= 13 * 60 + 30,
          location: dto.location ?? existing.location,
          notes: dto.notes ? `${existing.notes ? existing.notes + ' | ' : ''}${dto.notes}` : existing.notes,
        },
        include: {
          employee: {
            include: { department: true, designation: true },
          },
        },
      });
    }

    return this.prisma.attendance.create({
      data: {
        companyId,
        employeeId: employee.id,
        date: today,
        checkIn: now,
        status: now.getHours() * 60 + now.getMinutes() > 13 * 60 + 30 ? AttendanceStatus.HALF_DAY : AttendanceStatus.PRESENT,
        isLate: now.getHours() * 60 + now.getMinutes() > 9 * 60 + 40 && now.getHours() * 60 + now.getMinutes() <= 13 * 60 + 30,
        location: dto.location,
        notes: dto.notes,
      },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });
  }

  /**
   * Check out for authenticated employee
   */
  async checkOut(userId: string, companyId: string, dto: CheckOutDto) {
    const employee = await this.getEmployeeForUser(userId, companyId);
    const today = this.getTodayDate();

    const existing = await this.prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
    });

    if (!existing || !existing.checkIn) {
      throw new BadRequestException('Cannot check out without checking in first');
    }

    if (existing.checkOut) {
      throw new ConflictException('Already checked out for today');
    }

    const now = new Date();
    const checkInMs = new Date(existing.checkIn).getTime();
    const checkOutMs = now.getTime();
    const diffHours = Math.max(0, (checkOutMs - checkInMs) / (1000 * 60 * 60));
    const workHours = parseFloat(diffHours.toFixed(2));

    // Overtime if worked more than 8 hours
    const overtime = workHours > 8 ? parseFloat((workHours - 8).toFixed(2)) : 0;
    const status = workHours < 4 ? AttendanceStatus.HALF_DAY : AttendanceStatus.PRESENT;

    return this.prisma.attendance.update({
      where: { id: existing.id },
      data: {
        checkOut: now,
        workHours,
        overtime,
        status,
        notes: dto.notes ? `${existing.notes ? existing.notes + ' | ' : ''}${dto.notes}` : existing.notes,
        location: dto.location ?? existing.location,
      },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });
  }

  /**
   * Get authenticated employee's attendance status for today
   */
  async getMyTodayAttendance(userId: string, companyId: string) {
    const employee = await this.getEmployeeForUser(userId, companyId);
    const today = this.getTodayDate();

    const record = await this.prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: today,
        },
      },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });

    return {
      employee,
      attendance: record || null,
      isCheckedIn: !!record?.checkIn,
      isCheckedOut: !!record?.checkOut,
    };
  }

  /**
   * Get employee attendance history / monthly view
   */
  async getMyAttendanceHistory(
    userId: string,
    companyId: string,
    month?: number,
    year?: number,
  ) {
    const employee = await this.getEmployeeForUser(userId, companyId);
    const now = new Date();
    const targetYear = year ?? now.getFullYear();
    const targetMonth = month ?? now.getMonth() + 1;

    const startDate = new Date(Date.UTC(targetYear, targetMonth - 1, 1));
    const endDate = new Date(Date.UTC(targetYear, targetMonth, 0, 23, 59, 59, 999));

    const records = await this.prisma.attendance.findMany({
      where: {
        employeeId: employee.id,
        companyId,
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: { date: 'asc' },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });

    return {
      employee,
      year: targetYear,
      month: targetMonth,
      records,
    };
  }

  /**
   * Admin: Get attendance summary dashboard counters
   */
  async getAdminSummary(companyId: string, dateStr?: string) {
    const targetDate = dateStr ? new Date(dateStr) : this.getTodayDate();
    const dateStart = new Date(Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()));

    const [totalEmployees, todayAttendance] = await Promise.all([
      this.prisma.employee.count({
        where: { companyId, isActive: true },
      }),
      this.prisma.attendance.findMany({
        where: {
          companyId,
          date: dateStart,
        },
      }),
    ]);

    let presentToday = 0;
    let lateArrivals = 0;
    let halfDay = 0;
    let onLeave = 0;

    for (const r of todayAttendance) {
      if (r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.HALF_DAY || r.checkIn) {
        presentToday++;
      }
      if (r.status === AttendanceStatus.HALF_DAY) halfDay++;
      else if (r.status === AttendanceStatus.ON_LEAVE) onLeave++;

      // Late arrival: if check in is after 09:30 AM local time
      if (r.checkIn) {
        const checkInHour = new Date(r.checkIn).getHours();
        const checkInMinute = new Date(r.checkIn).getMinutes();
        if (checkInHour > 9 || (checkInHour === 9 && checkInMinute > 30)) {
          lateArrivals++;
        }
      }
    }

    const absentToday = Math.max(0, totalEmployees - presentToday - onLeave);

    return {
      date: dateStart,
      totalEmployees,
      presentToday,
      absentToday,
      onLeave,
      lateArrivals,
      halfDay,
      attendanceRate: totalEmployees > 0 ? parseFloat(((presentToday / totalEmployees) * 100).toFixed(1)) : 0,
    };
  }

  /**
   * Admin: Get all attendance records with filters and pagination
   */
  async findAllAdmin(companyId: string, filter: AttendanceFilterDto) {
    const { skip, take, page, limit, orderBy } = buildPaginationQuery(filter);

    const where: Prisma.AttendanceWhereInput = {
      companyId,
      ...(filter.employeeId ? { employeeId: filter.employeeId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.departmentId
        ? {
            employee: {
              departmentId: filter.departmentId,
            },
          }
        : {}),
      ...(filter.search
        ? {
            employee: {
              OR: [
                { firstName: { contains: filter.search, mode: 'insensitive' } },
                { lastName: { contains: filter.search, mode: 'insensitive' } },
                { employeeCode: { contains: filter.search, mode: 'insensitive' } },
                { email: { contains: filter.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
      ...(filter.date
        ? {
            date: new Date(filter.date),
          }
        : {}),
      ...(filter.fromDate || filter.toDate
        ? {
            date: {
              ...(filter.fromDate ? { gte: new Date(filter.fromDate) } : {}),
              ...(filter.toDate ? { lte: new Date(filter.toDate) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.attendance.findMany({
        where,
        skip,
        take,
        orderBy: orderBy || { date: 'desc' },
        include: {
          employee: {
            include: { department: true, designation: true },
          },
        },
      }),
      this.prisma.attendance.count({ where }),
    ]);

    return buildPaginatedResponse(items, total, page, limit);
  }

  /**
   * Admin: Get attendance by specific employeeId
   */
  async findByEmployee(companyId: string, employeeId: string, query: AttendanceFilterDto) {
    return this.findAllAdmin(companyId, { ...query, employeeId });
  }

  /**
   * Admin: Correct / Regularize attendance record
   */
  async correctAttendance(companyId: string, id: string, dto: AttendanceCorrectionDto) {
    const existing = await this.prisma.attendance.findFirst({
      where: { id, companyId },
    });
    if (!existing) {
      throw new NotFoundException('Attendance record not found');
    }

    let workHours = dto.workHours !== undefined ? dto.workHours : existing.workHours;
    const checkIn = dto.checkIn ? new Date(dto.checkIn) : existing.checkIn;
    const checkOut = dto.checkOut ? new Date(dto.checkOut) : existing.checkOut;

    // Recalculate work hours if checkIn and checkOut exist and workHours wasn't explicitly given
    if (checkIn && checkOut && dto.workHours === undefined) {
      const diffMs = checkOut.getTime() - checkIn.getTime();
      workHours = Math.max(0, parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2)));
    }

    return this.prisma.attendance.update({
      where: { id },
      data: {
        checkIn,
        checkOut,
        status: dto.status ?? existing.status,
        workHours,
        overtime: dto.overtime !== undefined ? dto.overtime : existing.overtime,
        notes: dto.notes ? `${existing.notes ? existing.notes + ' | Regularized: ' : 'Regularized: '}${dto.notes}` : existing.notes,
      },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });
  }

  // --- Retain backward compatible standard CRUD methods ---

  async create(companyId: string, dto: CreateAttendanceDto) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, companyId },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found in this company');
    }

    const date = new Date(dto.date);
    const existing = await this.prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: dto.employeeId, date } },
    });
    if (existing) {
      throw new ConflictException(
        'Attendance already recorded for this employee on this date',
      );
    }

    return this.prisma.attendance.create({
      data: {
        companyId,
        employeeId: dto.employeeId,
        date,
        checkIn: dto.checkIn ? new Date(dto.checkIn) : undefined,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
        status: dto.status,
        workHours: dto.workHours,
        overtime: dto.overtime,
        notes: dto.notes,
        location: dto.location,
      },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });
  }

  async findAll(companyId: string, query: AttendanceFilterDto) {
    return this.findAllAdmin(companyId, query);
  }

  async findOne(companyId: string, id: string) {
    const record = await this.prisma.attendance.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });
    if (!record) {
      throw new NotFoundException('Attendance record not found');
    }
    return record;
  }

  async update(companyId: string, id: string, dto: UpdateAttendanceDto) {
    await this.findOne(companyId, id);
    return this.prisma.attendance.update({
      where: { id },
      data: {
        checkIn: dto.checkIn ? new Date(dto.checkIn) : undefined,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
        status: dto.status,
        workHours: dto.workHours,
        overtime: dto.overtime,
        notes: dto.notes,
        location: dto.location,
      },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
      },
    });
  }

  async remove(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.attendance.delete({ where: { id } });
  }
}
