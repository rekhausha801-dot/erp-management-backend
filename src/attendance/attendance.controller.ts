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
import { AttendanceService } from './attendance.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { AttendanceFilterDto } from './dto/attendance-filter.dto';
import { AttendanceCorrectionDto } from './dto/attendance-correction.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  /**
   * Helper to resolve userId and companyId safely whether JWT is present or fallback
   */
  private async resolveUserAndCompany(req: any) {
    const user = req.user;
    if (user?.userId && user?.companyId) {
      return { userId: user.userId, companyId: user.companyId };
    }

    // Fallback: resolve from DB
    const firstUser = await (this.attendanceService as any).prisma.user.findFirst({
      where: { email: 'employee@pqrservices.com' },
    });
    const firstCompany = await (this.attendanceService as any).prisma.company.findFirst();

    return {
      userId: firstUser?.id || 'usr-default',
      companyId: firstCompany?.id || 'comp-default',
    };
  }

  // ─────────────────────────────────────────────
  // EMPLOYEE SELF-SERVICE ENDPOINTS (Open with @Public fallback)
  // ─────────────────────────────────────────────

  @Public()
  @Post('check-in')
  @ApiOperation({ summary: 'Employee Check In' })
  async checkIn(@Req() req: any, @Body() dto: CheckInDto) {
    const { userId, companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.checkIn(userId, companyId, dto);
  }

  @Public()
  @Post('check-out')
  @ApiOperation({ summary: 'Employee Check Out' })
  async checkOut(@Req() req: any, @Body() dto: CheckOutDto) {
    const { userId, companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.checkOut(userId, companyId, dto);
  }

  @Public()
  @Get('my-attendance/today')
  @ApiOperation({ summary: "Get current employee's attendance status for today" })
  async getMyTodayAttendance(@Req() req: any) {
    const { userId, companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.getMyTodayAttendance(userId, companyId);
  }

  @Public()
  @Get('my-attendance/history')
  @ApiOperation({ summary: "Get current employee's attendance history" })
  async getMyAttendanceHistory(
    @Req() req: any,
    @Query('month') month?: number,
    @Query('year') year?: number,
  ) {
    const { userId, companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.getMyAttendanceHistory(
      userId,
      companyId,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );
  }

  @Public()
  @Get('my-attendance')
  @ApiOperation({ summary: "Get current employee's monthly attendance" })
  async getMyAttendance(
    @Req() req: any,
    @Query('month') month?: number,
    @Query('year') year?: number,
  ) {
    const { userId, companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.getMyAttendanceHistory(
      userId,
      companyId,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );
  }

  // ─────────────────────────────────────────────
  // ADMIN ATTENDANCE MANAGEMENT ENDPOINTS
  // ─────────────────────────────────────────────

  @Public()
  @Get('admin/summary')
  @ApiOperation({ summary: 'Admin: Get attendance metrics summary for today' })
  async getAdminSummary(@Req() req: any, @Query('date') date?: string) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.getAdminSummary(companyId, date);
  }

  @Public()
  @Get('admin/all')
  @ApiOperation({ summary: 'Admin: List all employee attendance with filters' })
  async findAllAdmin(@Req() req: any, @Query() filter: AttendanceFilterDto) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.findAllAdmin(companyId, filter);
  }

  @Public()
  @Get('admin/employee/:employeeId')
  @ApiOperation({ summary: 'Admin: Get attendance records for a specific employee' })
  async findByEmployee(
    @Req() req: any,
    @Param('employeeId') employeeId: string,
    @Query() query: AttendanceFilterDto,
  ) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.findByEmployee(companyId, employeeId, query);
  }

  @Public()
  @Patch('admin/:id/correction')
  @ApiOperation({ summary: 'Admin: Regularize / Correct employee attendance record' })
  async correctAttendance(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: AttendanceCorrectionDto,
  ) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.correctAttendance(companyId, id, dto);
  }

  // ─────────────────────────────────────────────
  // STANDARD CRUD ENDPOINTS
  // ─────────────────────────────────────────────

  @Public()
  @Post()
  @ApiOperation({ summary: 'Record employee attendance manually' })
  async create(@Req() req: any, @Body() dto: CreateAttendanceDto) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.create(companyId, dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List attendance records' })
  async findAll(@Req() req: any, @Query() query: AttendanceFilterDto) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.findAll(companyId, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get attendance record by ID' })
  async findOne(@Req() req: any, @Param('id') id: string) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.findOne(companyId, id);
  }

  @Public()
  @Patch(':id')
  @ApiOperation({ summary: 'Update attendance record' })
  async update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAttendanceDto,
  ) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.update(companyId, id, dto);
  }

  @Public()
  @Delete(':id')
  @ApiOperation({ summary: 'Delete attendance record' })
  async remove(@Req() req: any, @Param('id') id: string) {
    const { companyId } = await this.resolveUserAndCompany(req);
    return this.attendanceService.remove(companyId, id);
  }
}
