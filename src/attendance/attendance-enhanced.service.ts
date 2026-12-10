import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AttendanceEnhancedService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Authoritative backend status calculation:
   * - At or before shiftStart + graceMins (09:40) => PRESENT
   * - After 09:40 and <= halfDayCutoff (13:30) => LATE
   * - After 13:30 => HALF_DAY (takes priority over LATE)
   */
  calculateAttendanceStatus(
    punchIn: Date,
    shift?: { startTime?: string; graceMins?: number; halfDayCutoff?: string } | null,
  ): { status: AttendanceStatus; isLate: boolean } {
    const startStr = shift?.startTime || '09:30';
    const graceMins = shift?.graceMins ?? 10;
    const cutoffStr = shift?.halfDayCutoff || '13:30';

    const [sh, sm] = startStr.split(':').map(Number);
    const [ch, cm] = cutoffStr.split(':').map(Number);

    const punchMins = punchIn.getHours() * 60 + punchIn.getMinutes();
    const graceLimitMins = sh * 60 + sm + graceMins;
    const cutoffMins = ch * 60 + cm;

    if (punchMins > cutoffMins) {
      return { status: AttendanceStatus.HALF_DAY, isLate: false };
    }
    if (punchMins > graceLimitMins) {
      return { status: AttendanceStatus.PRESENT, isLate: true };
    }
    return { status: AttendanceStatus.PRESENT, isLate: false };
  }

  calculateWorkingMins(
    punchIn?: Date | null,
    punchOut?: Date | null,
    lunchOut?: Date | null,
    lunchIn?: Date | null,
  ): { totalBreakMins: number; workingMins: number } {
    if (!punchIn) return { totalBreakMins: 0, workingMins: 0 };
    const end = punchOut || new Date();
    let breakMins = 0;
    if (lunchOut) {
      const lunchEnd = lunchIn || new Date();
      breakMins = Math.max(0, Math.floor((lunchEnd.getTime() - lunchOut.getTime()) / 60000));
    }
    const grossMins = Math.max(0, Math.floor((end.getTime() - punchIn.getTime()) / 60000));
    return {
      totalBreakMins: breakMins,
      workingMins: Math.max(0, grossMins - breakMins),
    };
  }

  async getStats(companyId: string, dateStr?: string) {
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const dateOnly = new Date(targetDate.toISOString().split('T')[0]);

    const [totalEmployees, records, approvedLeaves] = await Promise.all([
      this.prisma.employee.count({ where: { companyId, isActive: true } }),
      this.prisma.attendance.findMany({
        where: { companyId, date: dateOnly },
        select: { employeeId: true, status: true, checkIn: true, isLate: true },
      }),
      this.prisma.leave.findMany({
        where: {
          companyId,
          status: 'APPROVED',
          startDate: { lte: dateOnly },
          endDate: { gte: dateOnly },
        },
        select: { employeeId: true },
      }),
    ]);

    const presentToday = records.filter((r: any) => r.status === AttendanceStatus.PRESENT).length;
    const lateArrivals = records.filter((r: any) => r.isLate).length;
    const absentees = records.filter((r: any) => r.status === AttendanceStatus.ABSENT).length;
    const halfDay = records.filter((r: any) => r.status === AttendanceStatus.HALF_DAY).length;
    const onLeave = approvedLeaves.length;

    const punchedOrLeaveIds = new Set([
      ...records.filter((r: any) => r.checkIn || r.status === AttendanceStatus.ABSENT).map((r: any) => r.employeeId),
      ...approvedLeaves.map((l: any) => l.employeeId),
    ]);
    const notPunchedYet = Math.max(0, totalEmployees - punchedOrLeaveIds.size);

    return {
      date: dateOnly.toISOString().split('T')[0],
      presentToday,
      lateArrivals,
      absentees,
      onLeave,
      halfDay,
      totalEmployees,
      notPunchedYet,
    };
  }

  async manualMark(companyId: string, dto: {
    employeeId: string;
    date: string;
    status?: AttendanceStatus;
    punchIn?: string;
    punchOut?: string;
    lunchOut?: string;
    lunchIn?: string;
    remarks?: string;
    reason?: string;
  }) {
    const dateOnly = new Date(dto.date.split('T')[0]);
    const existing = await this.prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: dto.employeeId, date: dateOnly } },
    });
    if (existing) {
      throw new ConflictException('Attendance record already exists for this employee and date.');
    }

    const punchIn = dto.punchIn ? new Date(dto.punchIn) : null;
    const punchOut = dto.punchOut ? new Date(dto.punchOut) : null;
    const lunchOut = dto.lunchOut ? new Date(dto.lunchOut) : null;
    const lunchIn = dto.lunchIn ? new Date(dto.lunchIn) : null;

    const calc = punchIn ? this.calculateAttendanceStatus(punchIn) : { status: dto.status || AttendanceStatus.PRESENT, isLate: false };
    const { totalBreakMins, workingMins } = this.calculateWorkingMins(punchIn, punchOut, lunchOut, lunchIn);

    return this.prisma.attendance.create({
      data: {
        companyId,
        employeeId: dto.employeeId,
        date: dateOnly,
        checkIn: punchIn,
        checkOut: punchOut,
        lunchOut,
        lunchIn,
        totalBreakMins,
        workingMins,
        status: dto.status || calc.status,
        isLate: calc.isLate,
        notes: dto.remarks || dto.reason || null,
      },
    });
  }

  async manualMarkBulk(companyId: string, employeeIds: string[], dto: any) {
    const results: any[] = [];
    for (const employeeId of employeeIds) {
      try {
        const rec = await this.manualMark(companyId, { ...dto, employeeId });
        results.push({ employeeId, success: true, id: rec.id });
      } catch (err: any) {
        results.push({ employeeId, success: false, error: err?.message });
      }
    }
    return results;
  }

  async listShifts(companyId: string) {
    return this.prisma.shift.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' } });
  }

  async createShift(companyId: string, dto: any) {
    return this.prisma.shift.create({
      data: {
        companyId,
        name: dto.name,
        startTime: dto.startTime || '09:30',
        endTime: dto.endTime || '18:30',
        graceMins: dto.graceMins ?? 10,
        halfDayCutoff: dto.halfDayCutoff || '13:30',
        lunchDurationMins: dto.lunchDurationMins ?? 60,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateShift(companyId: string, id: string, dto: any) {
    const existing = await this.prisma.shift.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Shift not found.');
    return this.prisma.shift.update({ where: { id }, data: { ...dto } });
  }

  async listRegularizations(companyId: string, employeeId?: string) {
    return this.prisma.attendanceRegularization.findMany({
      where: { companyId, ...(employeeId ? { employeeId } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createRegularization(companyId: string, employeeId: string, dto: any) {
    return this.prisma.attendanceRegularization.create({
      data: {
        companyId,
        employeeId,
        date: new Date(dto.date.split('T')[0]),
        requestType: dto.requestType,
        requestedTime: dto.requestedTime,
        reason: dto.reason,
        status: 'Pending',
      },
    });
  }

  async approveRegularization(companyId: string, id: string, reviewerId: string) {
    const req = await this.prisma.attendanceRegularization.findFirst({ where: { id, companyId } });
    if (!req) throw new NotFoundException('Regularization request not found.');
    if (req.status !== 'Pending') {
      throw new BadRequestException('Regularization request has already been processed.');
    }

    return this.prisma.attendanceRegularization.update({
      where: { id },
      data: { status: 'Approved', reviewedBy: reviewerId, reviewedAt: new Date() },
    });
  }

  async rejectRegularization(companyId: string, id: string, reviewerId: string, rejectionReason: string) {
    if (!rejectionReason?.trim()) {
      throw new BadRequestException('Rejection reason is mandatory.');
    }
    const req = await this.prisma.attendanceRegularization.findFirst({ where: { id, companyId } });
    if (!req) throw new NotFoundException('Regularization request not found.');
    if (req.status !== 'Pending') {
      throw new BadRequestException('Regularization request has already been processed.');
    }

    return this.prisma.attendanceRegularization.update({
      where: { id },
      data: {
        status: 'Rejected',
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        rejectionReason,
      },
    });
  }
}
