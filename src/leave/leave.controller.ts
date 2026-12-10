import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import {
  CreateHolidayDto,
  CreateLeaveDto,
  CreateLeaveTypeDto,
} from './dto/create-leave.dto';
import { QueryLeaveDto } from './dto/query-leave.dto';
import {
  ApproveLeaveDto,
  RejectLeaveDto,
  UpdateLeaveDto,
} from './dto/update-leave.dto';
import { LeaveService } from './leave.service';

@ApiTags('Leave Management')
@ApiBearerAuth()
@Controller()
export class LeaveController {
  constructor(private readonly leaveService: LeaveService) {}

  /**
   * Helper to resolve userId and companyId with DB validation fallback
   */
  private async resolveUserAndCompany(req: any) {
    const prisma = (this.leaveService as any).prisma;
    const user = req?.user;

    if (user?.userId && user?.companyId) {
      const exists = await prisma.company.findUnique({ where: { id: user.companyId } });
      if (exists) {
        return { userId: user.userId, companyId: exists.id };
      }
    }

    const headerCompanyId = req?.headers?.['x-company-id'];
    if (headerCompanyId) {
      const exists = await prisma.company.findUnique({ where: { id: headerCompanyId } });
      if (exists) {
        return { userId: user?.userId || 'usr-default', companyId: exists.id };
      }
    }

    const firstCompany = await prisma.company.findFirst();
    const firstUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: 'employee@pqrservices.com' },
          { email: 'rekhausha801@gmail.com' },
        ],
      },
    });

    return {
      userId: user?.userId || firstUser?.id || 'usr-default',
      companyId: firstCompany?.id || 'comp-default',
    };
  }

  // ==========================================================================
  // EMPLOYEE PORTAL APIS (Self-Service)
  // Prefix: /my-leaves
  // ==========================================================================

  @Public()
  @Get('my-leaves/summary')
  @ApiOperation({ summary: 'Get employee dashboard leave summary cards' })
  async getMyLeaveSummary(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const employee = await this.leaveService.resolveEmployeeForUser(uid, cid);
    return this.leaveService.getEmployeeDashboardSummary(employee.id, employee.companyId);
  }

  @Public()
  @Get('my-leaves/balance')
  @ApiOperation({ summary: 'Get employee leave balance breakdown' })
  async getMyLeaveBalance(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Query('year') year: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const employee = await this.leaveService.resolveEmployeeForUser(uid, cid);
    const yr = year ? parseInt(year, 10) : new Date().getFullYear();
    return this.leaveService.getEmployeeLeaveBalances(employee.id, employee.companyId, yr);
  }

  @Public()
  @Post('my-leaves')
  @ApiOperation({ summary: 'Employee applies for leave (identity inferred from JWT)' })
  async applyMyLeave(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Body() dto: CreateLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const employee = await this.leaveService.resolveEmployeeForUser(uid, cid);
    return this.leaveService.applyLeave(employee.companyId, employee.id, dto);
  }

  @Public()
  @Get('my-leaves')
  @ApiOperation({ summary: 'Employee lists their own leave history' })
  async getMyLeaves(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Query() query: QueryLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const employee = await this.leaveService.resolveEmployeeForUser(uid, cid);
    query.employeeId = employee.id;
    return this.leaveService.findAll(employee.companyId, query);
  }

  @Public()
  @Get('my-leaves/:id')
  @ApiOperation({ summary: 'Employee views own leave request details' })
  async getMyLeaveDetail(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const employee = await this.leaveService.resolveEmployeeForUser(uid, cid);
    const leave = await this.leaveService.findOne(employee.companyId, id);
    if (leave.employeeId !== employee.id) {
      throw new Error('Unauthorized to view this leave request');
    }
    return leave;
  }

  @Public()
  @Patch('my-leaves/:id/cancel')
  @ApiOperation({ summary: 'Employee cancels own pending leave request' })
  async cancelMyLeave(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const employee = await this.leaveService.resolveEmployeeForUser(uid, cid);
    return this.leaveService.cancelLeave(employee.companyId, id, employee.id);
  }

  // ==========================================================================
  // ADMIN DASHBOARD & APPROVAL APIS
  // ==========================================================================

  @Public()
  @Get('leave-dashboard/summary')
  @ApiOperation({ summary: 'Admin Dashboard summary counters' })
  async getAdminDashboardSummary(@CompanyId() companyId: string, @Req() req: any) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.getAdminDashboardSummary(cid);
  }

  @Public()
  @Get('leave-requests')
  @ApiOperation({ summary: 'Admin lists all company leave requests' })
  async getLeaveRequests(
    @CompanyId() companyId: string,
    @Query() query: QueryLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.findAll(cid, query);
  }

  @Public()
  @Get('leave-requests/:id')
  @ApiOperation({ summary: 'Admin views single leave request' })
  async getLeaveRequest(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.findOne(cid, id);
  }

  @Public()
  @Patch('leave-requests/:id/approve')
  @ApiOperation({ summary: 'Admin approves a pending leave request' })
  async approveLeave(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: ApproveLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.approveLeave(cid, id, uid, dto);
  }

  @Public()
  @Patch('leave-requests/:id/reject')
  @ApiOperation({ summary: 'Admin rejects a pending leave request' })
  async rejectLeave(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: RejectLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.rejectLeave(cid, id, uid, dto);
  }

  // ==========================================================================
  // LEAVE BALANCES FOR STAFF
  // ==========================================================================

  @Public()
  @Get('leave/balances')
  @ApiOperation({ summary: 'Get employee leave balance matrix for staff' })
  async getStaffBalances(
    @CompanyId() companyId: string,
    @Query('year') year: string,
    @Query('branchId') branchId: string,
    @Query('departmentId') departmentId: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const yr = year ? parseInt(year, 10) : new Date().getFullYear();
    return this.leaveService.getAllStaffLeaveBalances(cid, yr, branchId, departmentId);
  }

  // ==========================================================================
  // LEAVE TYPES CRUD
  // Prefix: /leave/types
  // ==========================================================================

  @Public()
  @Post('leave/types')
  @ApiOperation({ summary: 'Create leave type' })
  async createLeaveType(
    @CompanyId() companyId: string,
    @Body() dto: CreateLeaveTypeDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.createLeaveType(cid, dto);
  }

  @Public()
  @Get('leave/types')
  @ApiOperation({ summary: 'List leave types' })
  async findLeaveTypes(@CompanyId() companyId: string, @Req() req: any) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.findLeaveTypes(cid);
  }

  @Public()
  @Patch('leave/types/:id')
  @ApiOperation({ summary: 'Update leave type' })
  async updateLeaveType(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateLeaveTypeDto>,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.updateLeaveType(cid, id, dto);
  }

  @Public()
  @Delete('leave/types/:id')
  @ApiOperation({ summary: 'Delete leave type' })
  async deleteLeaveType(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.deleteLeaveType(cid, id);
  }

  // ==========================================================================
  // COMPANY HOLIDAY CALENDAR
  // Prefix: /holidays
  // ==========================================================================

  @Public()
  @Get('holidays')
  @ApiOperation({ summary: 'List company holidays' })
  async findHolidays(
    @CompanyId() companyId: string,
    @Query('year') year: string,
    @Query('month') month: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const yr = year ? parseInt(year, 10) : undefined;
    const mo = month ? parseInt(month, 10) : undefined;
    return this.leaveService.findHolidays(cid, yr, mo);
  }

  @Public()
  @Post('holidays')
  @ApiOperation({ summary: 'Create holiday' })
  async createHoliday(
    @CompanyId() companyId: string,
    @Body() dto: CreateHolidayDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.createHoliday(cid, dto);
  }

  @Public()
  @Patch('holidays/:id')
  @ApiOperation({ summary: 'Update holiday' })
  async updateHoliday(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateHolidayDto>,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.updateHoliday(cid, id, dto);
  }

  @Public()
  @Delete('holidays/:id')
  @ApiOperation({ summary: 'Delete holiday' })
  async deleteHoliday(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.deleteHoliday(cid, id);
  }

  // ==========================================================================
  // COMPATIBILITY ENDPOINTS (/leave)
  // ==========================================================================

  @Public()
  @Post('leave')
  @ApiOperation({ summary: 'Submit leave request (Admin or Employee)' })
  async create(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Body() dto: CreateLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const empId = dto.employeeId;
    if (!empId) {
      throw new Error('Employee ID is required');
    }
    return this.leaveService.applyLeave(cid, empId, dto);
  }

  @Public()
  @Get('leave')
  @ApiOperation({ summary: 'List leave requests' })
  async findAll(
    @CompanyId() companyId: string,
    @Query() query: QueryLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.findAll(cid, query);
  }

  @Public()
  @Get('leave/:id')
  @ApiOperation({ summary: 'Get leave request by ID' })
  async findOne(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.findOne(cid, id);
  }

  @Public()
  @Patch('leave/:id')
  @ApiOperation({ summary: 'Approve, reject, or cancel leave request' })
  async update(
    @CurrentUser('userId') userId: string,
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateLeaveDto,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    const uid = userId || req?.user?.id || req?.user?.sub || resolved.userId;
    if (dto.status === 'APPROVED') {
      return this.leaveService.approveLeave(cid, id, uid, { adminRemarks: dto.adminRemarks });
    }
    if (dto.status === 'REJECTED') {
      return this.leaveService.rejectLeave(cid, id, uid, {
        rejectionReason: dto.rejectionReason,
        adminRemarks: dto.adminRemarks,
      });
    }
    if (dto.status === 'CANCELLED') {
      return this.leaveService.cancelLeave(cid, id);
    }
    return this.leaveService.findOne(cid, id);
  }

  @Public()
  @Delete('leave/:id')
  @ApiOperation({ summary: 'Delete leave request' })
  async remove(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    const cid = companyId || req?.user?.companyId || resolved.companyId;
    return this.leaveService.cancelLeave(cid, id);
  }
}
