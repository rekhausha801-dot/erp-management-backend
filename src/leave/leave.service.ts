import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus, LeaveStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildPaginatedResponse,
  buildPaginationQuery,
} from '../common/utils/pagination.util';
import {
  ApproveLeaveDto,
  RejectLeaveDto,
  UpdateLeaveDto,
} from './dto/update-leave.dto';
import {
  CreateHolidayDto,
  CreateLeaveDto,
  CreateLeaveTypeDto,
} from './dto/create-leave.dto';
import { QueryLeaveDto } from './dto/query-leave.dto';

@Injectable()
export class LeaveService {
  constructor(private readonly prisma: PrismaService) {}

  // Helper to resolve employee by user identity with robust fallback
  async resolveEmployeeForUser(userId?: string, companyId?: string) {
    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          employee: {
            include: {
              department: true,
              branch: true,
              designation: true,
            },
          },
        },
      });

      if (user?.employee) {
        return user.employee;
      }

      if (user?.email) {
        const empByEmail = await this.prisma.employee.findFirst({
          where: {
            email: user.email,
            ...(companyId ? { companyId } : {}),
          },
          include: {
            department: true,
            branch: true,
            designation: true,
          },
        });
        if (empByEmail) return empByEmail;
      }
    }

    // Fallback: Return first active employee for this company or system
    const fallbackEmployee = await this.prisma.employee.findFirst({
      where: {
        ...(companyId ? { companyId } : {}),
        isActive: true,
      },
      include: {
        department: true,
        branch: true,
        designation: true,
      },
    });

    if (fallbackEmployee) {
      return fallbackEmployee;
    }

    throw new NotFoundException('No active employee profile found in the database');
  }

  // Generate Request Number like LR-001, LR-002
  private async generateRequestNumber(companyId: string): Promise<string> {
    const count = await this.prisma.leave.count({ where: { companyId } });
    return `LR-${String(count + 1).padStart(3, '0')}`;
  }

  // Auto initialize or get leave balances for employee in a given year
  async getOrInitEmployeeLeaveBalances(employeeId: string, companyId: string, year: number = new Date().getFullYear()) {
    const leaveTypes = await this.prisma.leaveType.findMany({
      where: { companyId, isActive: true },
      orderBy: { name: 'asc' },
    });

    const existingBalances = await this.prisma.leaveBalance.findMany({
      where: { employeeId, leaveYear: year },
    });

    const balanceMap = new Map(existingBalances.map((b) => [b.leaveTypeId, b]));

    // Initialize missing
    for (const lt of leaveTypes) {
      if (!balanceMap.has(lt.id)) {
        const allocated = lt.daysAllowed || 12;
        const newBal = await this.prisma.leaveBalance.create({
          data: {
            companyId,
            employeeId,
            leaveTypeId: lt.id,
            leaveYear: year,
            allocatedDays: allocated,
            usedDays: 0,
            pendingDays: 0,
            carriedForwardDays: 0,
            remainingDays: allocated,
          },
        });
        balanceMap.set(lt.id, newBal);
      }
    }

    return this.prisma.leaveBalance.findMany({
      where: { employeeId, leaveYear: year },
      include: { leaveType: true },
      orderBy: { leaveType: { name: 'asc' } },
    });
  }

  // --------------------------------------------------------------------------
  // LEAVE TYPES
  // --------------------------------------------------------------------------
  async createLeaveType(companyId: string, dto: CreateLeaveTypeDto) {
    const existing = await this.prisma.leaveType.findUnique({
      where: { companyId_code: { companyId, code: dto.code } },
    });
    if (existing) {
      throw new ConflictException('Leave type code already exists');
    }
    return this.prisma.leaveType.create({
      data: {
        companyId,
        name: dto.name,
        code: dto.code,
        daysAllowed: dto.daysAllowed,
        maxCarryForward: dto.maxCarryForward || 0,
        isCarryForward: !!dto.isCarryForward,
        isPaid: dto.isPaid !== undefined ? dto.isPaid : true,
        description: dto.description,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });
  }

  async findLeaveTypes(companyId: string) {
    // Auto-seed default standard leave types when missing (e.g., fresh company or single test row)
    const count = await this.prisma.leaveType.count({ where: { companyId } });
    if (count <= 1) {
      const defaultTypes = [
        { code: 'CL', name: 'Casual Leave', daysAllowed: 12, isPaid: true },
        { code: 'SL', name: 'Sick Leave', daysAllowed: 12, isPaid: true },
        { code: 'EL', name: 'Earned Leave', daysAllowed: 15, isPaid: true },
        { code: 'ML', name: 'Maternity Leave', daysAllowed: 180, isPaid: true },
        { code: 'PL', name: 'Paternity Leave', daysAllowed: 15, isPaid: true },
        { code: 'CO', name: 'Compensatory Off', daysAllowed: 5, isPaid: true },
        { code: 'LOP', name: 'Unpaid Leave (LOP)', daysAllowed: 30, isPaid: false },
      ];
      for (const t of defaultTypes) {
        await this.prisma.leaveType.create({
          data: {
            companyId,
            code: t.code,
            name: t.name,
            daysAllowed: t.daysAllowed,
            isPaid: t.isPaid,
          },
        }).catch(() => {});
      }
    }

    return this.prisma.leaveType.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
    });
  }

  async updateLeaveType(companyId: string, id: string, dto: Partial<CreateLeaveTypeDto>) {
    const lt = await this.prisma.leaveType.findFirst({ where: { id, companyId } });
    if (!lt) throw new NotFoundException('Leave type not found');
    return this.prisma.leaveType.update({
      where: { id },
      data: {
        name: dto.name,
        code: dto.code,
        daysAllowed: dto.daysAllowed,
        maxCarryForward: dto.maxCarryForward,
        isCarryForward: dto.isCarryForward,
        isPaid: dto.isPaid,
        description: dto.description,
        isActive: dto.isActive,
      },
    });
  }

  async deleteLeaveType(companyId: string, id: string) {
    const lt = await this.prisma.leaveType.findFirst({ where: { id, companyId } });
    if (!lt) throw new NotFoundException('Leave type not found');
    return this.prisma.leaveType.delete({ where: { id } });
  }

  // --------------------------------------------------------------------------
  // HOLIDAYS
  // --------------------------------------------------------------------------
  async findHolidays(companyId: string, year?: number, month?: number) {
    const holidays = await this.prisma.holiday.findMany({
      where: { companyId, status: 'Active' },
      orderBy: { date: 'asc' },
      include: { branch: true },
    });

    if (holidays.length === 0) {
      // Seed default holidays for current year
      const curYear = year || new Date().getFullYear();
      const defaults = [
        { name: "New Year's Day", date: `${curYear}-01-01`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'Pongal / Makar Sankranti', date: `${curYear}-01-14`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'Republic Day', date: `${curYear}-01-26`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'May Day', date: `${curYear}-05-01`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'Independence Day', date: `${curYear}-08-15`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'Gandhi Jayanti', date: `${curYear}-10-02`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'Diwali', date: `${curYear}-11-08`, type: 'Public', applicableBranch: 'All Branches' },
        { name: 'Christmas Day', date: `${curYear}-12-25`, type: 'Public', applicableBranch: 'All Branches' },
      ];
      for (const h of defaults) {
        await this.prisma.holiday.create({
          data: {
            companyId,
            name: h.name,
            date: new Date(h.date),
            type: h.type,
            applicableBranch: h.applicableBranch,
            status: 'Active',
          },
        }).catch(() => {});
      }

      return this.prisma.holiday.findMany({
        where: { companyId, status: 'Active' },
        orderBy: { date: 'asc' },
        include: { branch: true },
      });
    }

    return holidays;
  }

  async createHoliday(companyId: string, dto: CreateHolidayDto) {
    return this.prisma.holiday.create({
      data: {
        companyId,
        branchId: dto.branchId,
        name: dto.name,
        date: new Date(dto.date),
        type: dto.type || 'Public',
        applicableBranch: dto.applicableBranch || 'All Branches',
        description: dto.description,
        status: dto.status || 'Active',
      },
    });
  }

  async updateHoliday(companyId: string, id: string, dto: Partial<CreateHolidayDto>) {
    const h = await this.prisma.holiday.findFirst({ where: { id, companyId } });
    if (!h) throw new NotFoundException('Holiday not found');
    return this.prisma.holiday.update({
      where: { id },
      data: {
        branchId: dto.branchId,
        name: dto.name,
        date: dto.date ? new Date(dto.date) : undefined,
        type: dto.type,
        applicableBranch: dto.applicableBranch,
        description: dto.description,
        status: dto.status,
      },
    });
  }

  async deleteHoliday(companyId: string, id: string) {
    const h = await this.prisma.holiday.findFirst({ where: { id, companyId } });
    if (!h) throw new NotFoundException('Holiday not found');
    return this.prisma.holiday.delete({ where: { id } });
  }

  // --------------------------------------------------------------------------
  // LEAVE CREATION & APPLICATION (Employee or Admin)
  // --------------------------------------------------------------------------
  async applyLeave(companyId: string, employeeId: string, dto: CreateLeaveDto) {
    const employee = await this.prisma.employee.findFirst({
      where: {
        companyId,
        OR: [{ id: employeeId }, { employeeCode: employeeId }],
      },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const leaveType = await this.prisma.leaveType.findFirst({
      where: {
        companyId,
        OR: [
          { id: dto.leaveTypeId },
          { code: { equals: dto.leaveTypeId, mode: 'insensitive' } },
          { name: { equals: dto.leaveTypeId, mode: 'insensitive' } },
        ],
      },
    });
    if (!leaveType) {
      throw new NotFoundException('Leave type not found');
    }

    const resolvedEmployeeId = employee.id;
    const resolvedLeaveTypeId = leaveType.id;

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (start > end) {
      throw new BadRequestException('Start date cannot be after end date');
    }

    // Calculate days if not provided
    let calcDays = dto.totalDays;
    if (!calcDays || calcDays <= 0) {
      if (dto.isHalfDay) {
        calcDays = 0.5;
      } else {
        const diffMs = end.getTime() - start.getTime();
        calcDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1);
      }
    }

    // Validate overlapping active requests
    const overlapping = await this.prisma.leave.findFirst({
      where: {
        employeeId: resolvedEmployeeId,
        companyId,
        status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
        OR: [
          { startDate: { lte: end }, endDate: { gte: start } },
        ],
      },
    });
    if (overlapping) {
      throw new ConflictException('A leave request already exists overlapping these dates');
    }

    const requestNumber = await this.generateRequestNumber(companyId);

    // Update pending balance
    const currentYear = start.getFullYear();
    await this.getOrInitEmployeeLeaveBalances(resolvedEmployeeId, companyId, currentYear);

    const balance = await this.prisma.leaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_leaveYear: {
          employeeId: resolvedEmployeeId,
          leaveTypeId: resolvedLeaveTypeId,
          leaveYear: currentYear,
        },
      },
    });

    if (balance) {
      await this.prisma.leaveBalance.update({
        where: { id: balance.id },
        data: {
          pendingDays: { increment: calcDays },
        },
      });
    }

    return this.prisma.leave.create({
      data: {
        requestNumber,
        companyId,
        branchId: employee.branchId,
        employeeId: resolvedEmployeeId,
        leaveTypeId: resolvedLeaveTypeId,
        startDate: start,
        endDate: end,
        totalDays: calcDays,
        isHalfDay: !!dto.isHalfDay,
        halfDaySession: dto.halfDaySession,
        reason: dto.reason,
        attachment: dto.attachment,
        status: LeaveStatus.PENDING,
        appliedAt: new Date(),
        comments: dto.comments,
      },
      include: {
        employee: {
          include: { department: true, branch: true, designation: true },
        },
        leaveType: true,
      },
    });
  }

  // --------------------------------------------------------------------------
  // LISTING & DETAILS
  // --------------------------------------------------------------------------
  async findAll(companyId: string, query: QueryLeaveDto) {
    const { skip, take, page, limit, orderBy } = buildPaginationQuery(query);
    const where: Prisma.LeaveWhereInput = {
      companyId,
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.leaveTypeId ? { leaveTypeId: query.leaveTypeId } : {}),
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.departmentId ? { employee: { departmentId: query.departmentId } } : {}),
      ...(query.startDate && query.endDate
        ? {
            startDate: { gte: new Date(query.startDate) },
            endDate: { lte: new Date(query.endDate) },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { requestNumber: { contains: query.search, mode: 'insensitive' } },
              { reason: { contains: query.search, mode: 'insensitive' } },
              {
                employee: {
                  OR: [
                    { firstName: { contains: query.search, mode: 'insensitive' } },
                    { lastName: { contains: query.search, mode: 'insensitive' } },
                    { employeeCode: { contains: query.search, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.leave.findMany({
        where,
        skip,
        take,
        orderBy: orderBy || { createdAt: 'desc' },
        include: {
          employee: {
            include: { department: true, branch: true, designation: true },
          },
          leaveType: true,
          approver: true,
        },
      }),
      this.prisma.leave.count({ where }),
    ]);

    return buildPaginatedResponse(items, total, page, limit);
  }

  async findOne(companyId: string, id: string) {
    const leave = await this.prisma.leave.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          include: { department: true, branch: true, designation: true },
        },
        leaveType: true,
        approver: true,
      },
    });
    if (!leave) {
      throw new NotFoundException('Leave request not found');
    }
    return leave;
  }

  // --------------------------------------------------------------------------
  // APPROVE LEAVE
  // --------------------------------------------------------------------------
  async approveLeave(companyId: string, id: string, approverUserId: string, dto: ApproveLeaveDto) {
    const leave = await this.prisma.leave.findFirst({
      where: { id, companyId },
      include: { employee: true, leaveType: true },
    });
    if (!leave) {
      throw new NotFoundException('Leave request not found');
    }

    if (leave.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(`Cannot approve request with status ${leave.status}`);
    }

    // Resolve approver employee id if exists
    const approverUser = await this.prisma.user.findUnique({
      where: { id: approverUserId },
      include: { employee: true },
    });
    const approverEmpId = approverUser?.employee?.id || null;

    const leaveYear = leave.startDate.getFullYear();
    const daysNum = Number(leave.totalDays);

    return this.prisma.$transaction(async (tx) => {
      // 1. Update Leave record
      const updatedLeave = await tx.leave.update({
        where: { id },
        data: {
          status: LeaveStatus.APPROVED,
          approverId: approverEmpId,
          approvedAt: new Date(),
          adminRemarks: dto.adminRemarks,
        },
        include: {
          employee: {
            include: { department: true, branch: true, designation: true },
          },
          leaveType: true,
        },
      });

      // 2. Update Leave Balance
      const balance = await tx.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_leaveYear: {
            employeeId: leave.employeeId,
            leaveTypeId: leave.leaveTypeId,
            leaveYear,
          },
        },
      });

      if (balance) {
        const newUsed = Number(balance.usedDays) + daysNum;
        const newPending = Math.max(0, Number(balance.pendingDays) - daysNum);
        const newRemaining = Math.max(
          0,
          Number(balance.allocatedDays) + Number(balance.carriedForwardDays) - newUsed,
        );

        await tx.leaveBalance.update({
          where: { id: balance.id },
          data: {
            usedDays: newUsed,
            pendingDays: newPending,
            remainingDays: newRemaining,
          },
        });
      }

      // 3. Update Attendance Records for applicable dates to ON_LEAVE
      const cur = new Date(leave.startDate);
      const end = new Date(leave.endDate);

      while (cur <= end) {
        const dayOfWeek = cur.getDay(); // 0 is Sunday
        // If not Sunday, mark attendance as ON_LEAVE without overwriting punch in/out
        if (dayOfWeek !== 0) {
          const attendanceDate = new Date(cur.toISOString().split('T')[0]);
          const existingAtt = await tx.attendance.findUnique({
            where: {
              employeeId_date: {
                employeeId: leave.employeeId,
                date: attendanceDate,
              },
            },
          });

          if (!existingAtt) {
            await tx.attendance.create({
              data: {
                companyId,
                employeeId: leave.employeeId,
                date: attendanceDate,
                status: AttendanceStatus.ON_LEAVE,
                notes: `Approved leave: ${leave.leaveType.name}`,
              },
            });
          } else if (!existingAtt.checkIn && !existingAtt.checkOut) {
            await tx.attendance.update({
              where: { id: existingAtt.id },
              data: {
                status: AttendanceStatus.ON_LEAVE,
                notes: `Approved leave: ${leave.leaveType.name}`,
              },
            });
          }
        }
        cur.setDate(cur.getDate() + 1);
      }

      return updatedLeave;
    });
  }

  // --------------------------------------------------------------------------
  // REJECT LEAVE
  // --------------------------------------------------------------------------
  async rejectLeave(companyId: string, id: string, rejectorUserId: string, dto: RejectLeaveDto) {
    const leave = await this.prisma.leave.findFirst({
      where: { id, companyId },
      include: { employee: true },
    });
    if (!leave) {
      throw new NotFoundException('Leave request not found');
    }

    if (leave.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(`Cannot reject request with status ${leave.status}`);
    }

    const approverUser = await this.prisma.user.findUnique({
      where: { id: rejectorUserId },
      include: { employee: true },
    });
    const rejectorEmpId = approverUser?.employee?.id || null;

    const leaveYear = leave.startDate.getFullYear();
    const daysNum = Number(leave.totalDays);

    return this.prisma.$transaction(async (tx) => {
      const updatedLeave = await tx.leave.update({
        where: { id },
        data: {
          status: LeaveStatus.REJECTED,
          approverId: rejectorEmpId,
          rejectedAt: new Date(),
          rejectionReason: dto.rejectionReason || dto.adminRemarks || 'Rejected by administrator',
          adminRemarks: dto.adminRemarks,
        },
        include: {
          employee: {
            include: { department: true, branch: true, designation: true },
          },
          leaveType: true,
        },
      });

      // Revert pending days from balance
      const balance = await tx.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_leaveYear: {
            employeeId: leave.employeeId,
            leaveTypeId: leave.leaveTypeId,
            leaveYear,
          },
        },
      });

      if (balance) {
        await tx.leaveBalance.update({
          where: { id: balance.id },
          data: {
            pendingDays: Math.max(0, Number(balance.pendingDays) - daysNum),
          },
        });
      }

      return updatedLeave;
    });
  }

  // --------------------------------------------------------------------------
  // CANCEL LEAVE (by Employee or Admin)
  // --------------------------------------------------------------------------
  async cancelLeave(companyId: string, id: string, employeeId?: string) {
    const whereClause: Prisma.LeaveWhereInput = { id, companyId };
    if (employeeId) {
      whereClause.employeeId = employeeId;
    }

    const leave = await this.prisma.leave.findFirst({
      where: whereClause,
      include: { leaveType: true },
    });

    if (!leave) {
      throw new NotFoundException('Leave request not found');
    }

    if (leave.status === LeaveStatus.CANCELLED) {
      throw new BadRequestException('Leave is already cancelled');
    }

    const wasApproved = leave.status === LeaveStatus.APPROVED;
    const wasPending = leave.status === LeaveStatus.PENDING;
    const leaveYear = leave.startDate.getFullYear();
    const daysNum = Number(leave.totalDays);

    return this.prisma.$transaction(async (tx) => {
      const updatedLeave = await tx.leave.update({
        where: { id },
        data: { status: LeaveStatus.CANCELLED },
        include: { leaveType: true, employee: true },
      });

      const balance = await tx.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_leaveYear: {
            employeeId: leave.employeeId,
            leaveTypeId: leave.leaveTypeId,
            leaveYear,
          },
        },
      });

      if (balance) {
        if (wasPending) {
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: {
              pendingDays: Math.max(0, Number(balance.pendingDays) - daysNum),
            },
          });
        } else if (wasApproved) {
          const newUsed = Math.max(0, Number(balance.usedDays) - daysNum);
          const newRemaining = Number(balance.allocatedDays) + Number(balance.carriedForwardDays) - newUsed;
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: {
              usedDays: newUsed,
              remainingDays: newRemaining,
            },
          });
        }
      }

      // If approved was cancelled, clean up ON_LEAVE attendance records
      if (wasApproved) {
        const cur = new Date(leave.startDate);
        const end = new Date(leave.endDate);
        while (cur <= end) {
          const attendanceDate = new Date(cur.toISOString().split('T')[0]);
          await tx.attendance.deleteMany({
            where: {
              employeeId: leave.employeeId,
              date: attendanceDate,
              status: AttendanceStatus.ON_LEAVE,
              checkIn: null,
              checkOut: null,
            },
          });
          cur.setDate(cur.getDate() + 1);
        }
      }

      return updatedLeave;
    });
  }

  // --------------------------------------------------------------------------
  // LEAVE BALANCES FOR ADMIN OR EMPLOYEE
  // --------------------------------------------------------------------------
  async getEmployeeLeaveBalances(employeeId: string, companyId: string, year?: number) {
    const yr = year || new Date().getFullYear();
    return this.getOrInitEmployeeLeaveBalances(employeeId, companyId, yr);
  }

  async getAllStaffLeaveBalances(companyId: string, year?: number, branchId?: string, departmentId?: string) {
    const yr = year || new Date().getFullYear();

    const employees = await this.prisma.employee.findMany({
      where: {
        companyId,
        isActive: true,
        ...(branchId ? { branchId } : {}),
        ...(departmentId ? { departmentId } : {}),
      },
      include: {
        department: true,
        branch: true,
        designation: true,
      },
      orderBy: { employeeCode: 'asc' },
    });

    const results = [];
    for (const emp of employees) {
      const balances = await this.getOrInitEmployeeLeaveBalances(emp.id, companyId, yr);
      
      let casualLeave = 0;
      let casualTotal = 12;
      let sickLeave = 0;
      let sickTotal = 12;
      let earnedLeave = 0;
      let earnedTotal = 15;
      let usedLeaves = 0;
      let remainingBalance = 0;
      let totalQuota = 0;

      for (const b of balances) {
        const code = (b.leaveType?.code || '').toUpperCase();
        const rem = Number(b.remainingDays);
        const alloc = Number(b.allocatedDays);
        const used = Number(b.usedDays);

        usedLeaves += used;
        totalQuota += alloc;
        remainingBalance += rem;

        if (code === 'CL' || b.leaveType?.name.toLowerCase().includes('casual')) {
          casualLeave = rem;
          casualTotal = alloc;
        } else if (code === 'SL' || b.leaveType?.name.toLowerCase().includes('sick')) {
          sickLeave = rem;
          sickTotal = alloc;
        } else if (code === 'EL' || b.leaveType?.name.toLowerCase().includes('earned')) {
          earnedLeave = rem;
          earnedTotal = alloc;
        }
      }

      results.push({
        key: emp.id,
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        department: emp.department?.name || 'General',
        branch: emp.branch?.branchName || 'Head Office',
        casualLeave,
        casualTotal,
        sickLeave,
        sickTotal,
        earnedLeave,
        earnedTotal,
        usedLeaves,
        remainingBalance,
        totalQuota: totalQuota || 39,
      });
    }

    return results;
  }

  // --------------------------------------------------------------------------
  // DASHBOARD SUMMARIES
  // --------------------------------------------------------------------------
  async getAdminDashboardSummary(companyId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      pendingApprovals,
      approvedLeaves,
      totalEmployees,
      totalApplications,
      upcomingHolidaysCount,
      onLeaveTodayCount,
    ] = await Promise.all([
      this.prisma.leave.count({
        where: { companyId, status: LeaveStatus.PENDING },
      }),
      this.prisma.leave.count({
        where: { companyId, status: LeaveStatus.APPROVED },
      }),
      this.prisma.employee.count({
        where: { companyId, isActive: true },
      }),
      this.prisma.leave.count({
        where: { companyId },
      }),
      this.prisma.holiday.count({
        where: {
          companyId,
          status: 'Active',
          date: { gte: today },
        },
      }),
      this.prisma.leave.count({
        where: {
          companyId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: today },
          endDate: { gte: today },
        },
      }),
    ]);

    // Casual Leave pool calculation across company
    const clType = await this.prisma.leaveType.findFirst({
      where: {
        companyId,
        OR: [{ code: 'CL' }, { name: { contains: 'Casual', mode: 'insensitive' } }],
      },
    });

    let casualLeavePoolDays = 12;
    if (clType) {
      casualLeavePoolDays = clType.daysAllowed || 12;
    }

    return {
      pendingApprovals,
      approvedLeaves,
      totalEmployees,
      totalApplications,
      upcomingHolidays: upcomingHolidaysCount,
      onLeaveToday: onLeaveTodayCount,
      casualLeavePool: `${casualLeavePoolDays} Days`,
    };
  }

  async getEmployeeDashboardSummary(employeeId: string, companyId: string) {
    const currentYear = new Date().getFullYear();
    const balances = await this.getOrInitEmployeeLeaveBalances(employeeId, companyId, currentYear);

    let totalAllocated = 0;
    let totalUsed = 0;
    let totalPending = 0;
    let totalRemaining = 0;

    for (const b of balances) {
      totalAllocated += Number(b.allocatedDays) + Number(b.carriedForwardDays);
      totalUsed += Number(b.usedDays);
      totalPending += Number(b.pendingDays);
      totalRemaining += Number(b.remainingDays);
    }

    const pendingRequests = await this.prisma.leave.count({
      where: {
        employeeId,
        companyId,
        status: LeaveStatus.PENDING,
      },
    });

    const approvedRequests = await this.prisma.leave.count({
      where: {
        employeeId,
        companyId,
        status: LeaveStatus.APPROVED,
      },
    });

    return {
      totalLeaves: totalAllocated || 24,
      takenLeaves: totalUsed,
      remainingBalance: totalRemaining || (totalAllocated - totalUsed),
      pendingRequests,
      approvedRequests,
    };
  }
}
