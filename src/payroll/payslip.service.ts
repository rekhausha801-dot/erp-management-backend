import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildPaginatedResponse,
  buildPaginationQuery,
} from '../common/utils/pagination.util';

@Injectable()
export class PayslipService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveEmployeeForUser(userId?: string, companyId?: string) {
    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          employee: {
            include: { department: true, branch: true, designation: true },
          },
        },
      });
      if (user?.employee) return user.employee;

      if (user?.email) {
        const empByEmail = await this.prisma.employee.findFirst({
          where: { email: user.email, ...(companyId ? { companyId } : {}) },
          include: { department: true, branch: true, designation: true },
        });
        if (empByEmail) return empByEmail;
      }
    }

    const fallback = await this.prisma.employee.findFirst({
      where: { ...(companyId ? { companyId } : {}), isActive: true },
      include: { department: true, branch: true, designation: true },
    });
    if (!fallback) {
      throw new NotFoundException('No active employee profile found');
    }
    return fallback;
  }

  private async generatePayslipNumber(companyId: string, year: number): Promise<string> {
    const count = await this.prisma.payslip.count({ where: { companyId } });
    return `PS-${year}-${String(101 + count).padStart(3, '0')}`;
  }

  // --------------------------------------------------------------------------
  // LIVE PAYROLL ATTENDANCE SUMMARY (Employees + Attendance + Approved Leaves)
  // --------------------------------------------------------------------------
  async getPayrollAttendanceSummary(companyId: string, month: number, year: number) {
    const employees = await this.prisma.employee.findMany({
      where: { companyId, isActive: true },
      include: { department: true, branch: true, designation: true },
      orderBy: { employeeCode: 'asc' },
    });

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));

    const results = [];
    for (const emp of employees) {
      const [attRecords, approvedLeaves] = await Promise.all([
        this.prisma.attendance.findMany({
          where: {
            companyId,
            employeeId: emp.id,
            date: { gte: monthStart, lte: monthEnd },
          },
        }),
        this.prisma.leave.findMany({
          where: {
            companyId,
            employeeId: emp.id,
            status: 'APPROVED',
            startDate: { lte: monthEnd },
            endDate: { gte: monthStart },
          },
          include: { leaveType: true },
        }),
      ]);

      const workingDays = 26;
      const presentDays = attRecords.filter(
        (a) => a.status === 'PRESENT' || a.status === 'WORK_FROM_HOME',
      ).length;
      const absentDays = attRecords.filter((a) => a.status === 'ABSENT').length;
      const halfDays = attRecords.filter((a) => a.status === 'HALF_DAY').length;
      const overtimeHours = attRecords.reduce(
        (acc, a) => acc + Number(a.overtime || 0),
        0,
      );

      let paidLeave = 0;
      let unpaidLeave = 0;
      for (const lv of approvedLeaves) {
        if (lv.leaveType?.isPaid === false) {
          unpaidLeave += Number(lv.totalDays || 0);
        } else {
          paidLeave += Number(lv.totalDays || 0);
        }
      }

      results.push({
        id: emp.id,
        employeeId: emp.employeeCode || emp.id,
        employeeName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || 'Employee',
        department: emp.department?.name || 'Service',
        branch: emp.branch?.branchName || 'Head Office',
        basicSalary: Number(emp.basicSalary || 28000) || 28000,
        workingDays,
        presentDays: attRecords.length > 0 ? presentDays : workingDays,
        absentDays,
        halfDays,
        paidLeave,
        unpaidLeave,
        lateArrivals: 0,
        overtimeHours,
      });
    }

    return results;
  }

  // --------------------------------------------------------------------------
  // ADMIN DASHBOARD SUMMARY
  // --------------------------------------------------------------------------
  async getAdminDashboardSummary(companyId: string) {
    const [totalPayslips, generatedPayslips, paidPayslips, pendingPayments, agg] =
      await Promise.all([
        this.prisma.payslip.count({ where: { companyId } }),
        this.prisma.payslip.count({
          where: { companyId, status: { in: ['GENERATED', 'PAID'] } },
        }),
        this.prisma.payslip.count({
          where: { companyId, paymentStatus: 'PAID' },
        }),
        this.prisma.payslip.count({
          where: { companyId, paymentStatus: { not: 'PAID' } },
        }),
        this.prisma.payslip.aggregate({
          where: { companyId },
          _sum: { netSalary: true },
        }),
      ]);

    return {
      totalPayslips,
      generatedPayslips,
      paidPayslips,
      pendingPayments,
      totalNetSalary: Number(agg._sum.netSalary || 0),
    };
  }

  // --------------------------------------------------------------------------
  // ADMIN LIST & DETAILS
  // --------------------------------------------------------------------------
  async findAllAdmin(companyId: string, query: any) {
    const { skip, take, page, limit, orderBy } = buildPaginationQuery(query);
    const where: Prisma.PayslipWhereInput = {
      companyId,
      ...(query.month ? { month: Number(query.month) } : {}),
      ...(query.year ? { year: Number(query.year) } : {}),
      ...(query.paymentStatus ? { paymentStatus: String(query.paymentStatus).toUpperCase() } : {}),
      ...(query.department
        ? { employee: { department: { name: { equals: query.department, mode: 'insensitive' } } } }
        : {}),
      ...(query.branch
        ? { employee: { branch: { branchName: { equals: query.branch, mode: 'insensitive' } } } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { payslipNumber: { contains: query.search, mode: 'insensitive' } },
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
      this.prisma.payslip.findMany({
        where,
        skip,
        take,
        orderBy: orderBy || [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'desc' }],
        include: {
          employee: {
            include: { department: true, branch: true, designation: true },
          },
          company: true,
          payroll: true,
        },
      }),
      this.prisma.payslip.count({ where }),
    ]);

    return buildPaginatedResponse(items, total, page, limit);
  }

  async findOneAdmin(companyId: string, id: string) {
    const payslip = await this.prisma.payslip.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          include: { department: true, branch: true, designation: true },
        },
        company: true,
        payroll: true,
        items: true,
      },
    });
    if (!payslip) throw new NotFoundException('Payslip not found');
    return payslip;
  }

  // --------------------------------------------------------------------------
  // GENERATE PAYSLIPS FROM APPROVED PAYROLL
  // --------------------------------------------------------------------------
  async generatePayslips(
    companyId: string,
    month: number,
    year: number,
    userId: string,
    employeeIds?: string[],
  ) {
    if (!month || !year) {
      throw new BadRequestException('Month and year are required');
    }

    return this.prisma.$transaction(async (tx) => {
      let payroll = await tx.payroll.findUnique({
        where: { companyId_month_year: { companyId, month, year } },
      });

      if (!payroll) {
        payroll = await tx.payroll.create({
          data: {
            companyId,
            month,
            year,
            status: 'APPROVED',
            processedAt: new Date(),
            processedBy: userId,
          },
        });
      } else if (payroll.status === 'DRAFT') {
        throw new BadRequestException('Cannot generate payslips from unapproved DRAFT payroll');
      }

      const employees = await tx.employee.findMany({
        where: {
          companyId,
          isActive: true,
          ...(employeeIds && employeeIds.length > 0 ? { id: { in: employeeIds } } : {}),
        },
      });

      const created: any[] = [];
      const monthStart = new Date(Date.UTC(year, month - 1, 1));
      const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));

      for (const emp of employees) {
        const exists = await tx.payslip.findUnique({
          where: { payrollId_employeeId: { payrollId: payroll.id, employeeId: emp.id } },
        });
        if (exists) continue;

        const attRecords = await tx.attendance.findMany({
          where: {
            companyId,
            employeeId: emp.id,
            date: { gte: monthStart, lte: monthEnd },
          },
        });

        const approvedLeaves = await tx.leave.findMany({
          where: {
            companyId,
            employeeId: emp.id,
            status: 'APPROVED',
            startDate: { lte: monthEnd },
            endDate: { gte: monthStart },
          },
          include: { leaveType: true },
        });

        const workingDays = 26;
        const presentDays =
          attRecords.filter((a) => a.status === 'PRESENT' || a.status === 'WORK_FROM_HOME').length ||
          workingDays;
        const absentDays = attRecords.filter((a) => a.status === 'ABSENT').length;
        const halfDays = attRecords.filter((a) => a.status === 'HALF_DAY').length;
        const overtimeHours = attRecords.reduce((acc, a) => acc + Number(a.overtime || 0), 0);

        let paidLeaves = 0;
        let unpaidLeaves = 0;
        for (const lv of approvedLeaves) {
          if (lv.leaveType?.isPaid === false) {
            unpaidLeaves += Number(lv.totalDays || 0);
          } else {
            paidLeaves += Number(lv.totalDays || 0);
          }
        }

        const basicSalary = Number(emp.basicSalary || 28000) || 28000;
        const hra = Math.round(basicSalary * 0.4);
        const da = Math.round(basicSalary * 0.1);
        const otherAllowances = 3500;
        const overtimeAmount = Math.round(overtimeHours * 250);
        const grossSalary = basicSalary + hra + da + otherAllowances + overtimeAmount;

        const pf = Math.round(basicSalary * 0.12);
        const esi = grossSalary <= 21000 ? Math.round(grossSalary * 0.0075) : 0;
        const lopDays = unpaidLeaves + absentDays + halfDays * 0.5;
        const lopDeduction = Math.round((grossSalary / workingDays) * lopDays);
        const otherDeductions = 500;
        const totalDeductions = pf + esi + lopDeduction + otherDeductions;
        const netSalary = Math.max(0, grossSalary - totalDeductions);

        const payslipNumber = await this.generatePayslipNumber(companyId, year);

        const ps = await tx.payslip.create({
          data: {
            payslipNumber,
            companyId,
            branchId: emp.branchId,
            payrollId: payroll.id,
            employeeId: emp.id,
            month,
            year,
            basicSalary,
            hra,
            da,
            otherAllowances,
            overtimeAmount,
            grossSalary,
            pf,
            esi,
            lopDeduction,
            otherDeductions,
            totalDeductions,
            netSalary,
            workingDays,
            presentDays,
            paidLeaves,
            unpaidLeaves,
            absentDays,
            halfDays,
            overtimeHours,
            status: 'GENERATED',
            paymentStatus: 'PENDING',
            generatedAt: new Date(),
          },
          include: {
            employee: {
              include: { department: true, branch: true, designation: true },
            },
          },
        });
        created.push(ps);
      }

      return {
        payrollId: payroll.id,
        generatedCount: created.length,
        payslips: created,
      };
    });
  }

  // --------------------------------------------------------------------------
  // UPDATE PAYMENT STATUS (ADMIN)
  // --------------------------------------------------------------------------
  async updatePaymentStatus(
    companyId: string,
    id: string,
    paymentStatus: string,
    paymentReference: string | undefined,
    userId: string,
  ) {
    const existing = await this.prisma.payslip.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Payslip not found');

    const normalized = paymentStatus.toUpperCase();
    return this.prisma.$transaction(async (tx) => {
      return tx.payslip.update({
        where: { id },
        data: {
          paymentStatus: normalized,
          status: normalized === 'PAID' ? 'PAID' : 'GENERATED',
          paidAt: normalized === 'PAID' ? new Date() : null,
          paidBy: normalized === 'PAID' ? userId : null,
          paymentReference,
        },
        include: {
          employee: {
            include: { department: true, branch: true, designation: true },
          },
        },
      });
    });
  }

  // --------------------------------------------------------------------------
  // EMPLOYEE SELF-SERVICE (/my-payslips)
  // --------------------------------------------------------------------------
  async findMyPayslips(employeeId: string, companyId: string, query: any) {
    const where: Prisma.PayslipWhereInput = {
      employeeId,
      companyId,
      ...(query.month ? { month: Number(query.month) } : {}),
      ...(query.year ? { year: Number(query.year) } : {}),
    };

    const take = query.months ? Number(query.months) : 12;

    return this.prisma.payslip.findMany({
      where,
      take,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'desc' }],
      include: {
        employee: {
          include: { department: true, branch: true, designation: true },
        },
        company: true,
      },
    });
  }

  async findMyLatestPayslip(employeeId: string, companyId: string) {
    const latest = await this.prisma.payslip.findFirst({
      where: { employeeId, companyId },
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'desc' }],
      include: {
        employee: {
          include: { department: true, branch: true, designation: true },
        },
        company: true,
      },
    });
    return latest;
  }

  async findMyPayslipById(employeeId: string, companyId: string, id: string) {
    const payslip = await this.findOneAdmin(companyId, id);
    if (payslip.employeeId !== employeeId) {
      throw new ForbiddenException('You are not authorized to access this payslip');
    }
    return payslip;
  }

  // --------------------------------------------------------------------------
  // PDF GENERATION (Valid PDF 1.4 Buffer)
  // --------------------------------------------------------------------------
  generatePayslipPdfBuffer(payslip: any): Buffer {
    const empName = payslip.employee
      ? `${payslip.employee.firstName || ''} ${payslip.employee.lastName || ''}`.trim()
      : 'Employee';
    const empCode = payslip.employee?.employeeCode || 'EMP';
    const dept = payslip.employee?.department?.name || 'Service';
    const desig = payslip.employee?.designation?.name || 'Staff';
    const branch = payslip.employee?.branch?.branchName || 'Head Office';
    const companyName = payslip.company?.name || 'PQR Solutions & Services';
    const companyAddress = payslip.company?.address || 'Universal ERP Platform';
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const period = `${monthNames[(payslip.month || 1) - 1] || 'Nov'} ${payslip.year || 2026}`;

    const lines = [
      `${companyName}`,
      `${companyAddress}`,
      `============================================================`,
      `SALARY PAYSLIP - ${period} (${payslip.payslipNumber || payslip.id})`,
      `============================================================`,
      `Employee Name : ${empName} (${empCode})`,
      `Department    : ${dept}   | Designation: ${desig}`,
      `Branch        : ${branch}`,
      `------------------------------------------------------------`,
      `ATTENDANCE SUMMARY:`,
      `Working Days: ${payslip.workingDays} | Present: ${payslip.presentDays} | Paid Leave: ${payslip.paidLeaves}`,
      `Unpaid Leave: ${payslip.unpaidLeaves} | Absent: ${payslip.absentDays} | OT Hrs: ${Number(payslip.overtimeHours || 0)}`,
      `------------------------------------------------------------`,
      `EARNINGS (INR):`,
      `Basic Salary      : Rs. ${Number(payslip.basicSalary).toFixed(2)}`,
      `HRA               : Rs. ${Number(payslip.hra).toFixed(2)}`,
      `DA                : Rs. ${Number(payslip.da).toFixed(2)}`,
      `Other Allowances  : Rs. ${Number(payslip.otherAllowances).toFixed(2)}`,
      `Overtime Amount   : Rs. ${Number(payslip.overtimeAmount).toFixed(2)}`,
      `GROSS SALARY      : Rs. ${Number(payslip.grossSalary).toFixed(2)}`,
      `------------------------------------------------------------`,
      `DEDUCTIONS (INR):`,
      `PF                : Rs. ${Number(payslip.pf).toFixed(2)}`,
      `ESI               : Rs. ${Number(payslip.esi).toFixed(2)}`,
      `LOP Deduction     : Rs. ${Number(payslip.lopDeduction).toFixed(2)}`,
      `Other Deductions  : Rs. ${Number(payslip.otherDeductions).toFixed(2)}`,
      `TOTAL DEDUCTIONS  : Rs. ${Number(payslip.totalDeductions).toFixed(2)}`,
      `============================================================`,
      `NET SALARY        : Rs. ${Number(payslip.netSalary).toFixed(2)}`,
      `Payment Status    : ${payslip.paymentStatus}`,
      `Payment Date      : ${payslip.paidAt ? new Date(payslip.paidAt).toISOString().split('T')[0] : 'Pending'}`,
      `============================================================`,
    ];

    const escapePdf = (s: string) =>
      s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

    let contentStream = 'BT\n/F1 10 Tf\n50 760 Td\n14 TL\n';
    for (const line of lines) {
      contentStream += `(${escapePdf(line)}) Tj T*\n`;
    }
    contentStream += 'ET';

    const objs: string[] = [];
    objs.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
    objs.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj');
    objs.push(
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    );
    objs.push(
      `4 0 obj << /Length ${Buffer.byteLength(contentStream, 'utf8')} >> stream\n${contentStream}\nendstream endobj`,
    );
    objs.push(
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj',
    );

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [];
    for (const o of objs) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += o + '\n';
    }
    const xrefPos = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) {
      pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

    return Buffer.from(pdf, 'utf8');
  }
}
