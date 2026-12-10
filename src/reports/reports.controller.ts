<<<<<<< HEAD
import { Controller, Get, Query, Res } from '@nestjs/common';
=======
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Controller, Get } from '@nestjs/common';
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ReportQueryDto } from './dto/report-query.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTANT, Role.SUPERVISOR, Role.HR, Role.STORE_MANAGER)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get company-wide ERP executive overview report' })
  getOverview(@CompanyId() companyId: string) {
    return this.reportsService.getExecutiveOverview(companyId);
  }

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get Reports dashboard summary' })
  getDashboardSummary(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getDashboardSummary(companyId, query);
  }

  @Get('filters')
  @ApiOperation({ summary: 'Get available report filter options' })
  getFilters(@CompanyId() companyId: string) {
    return this.reportsService.getFilterOptions(companyId);
  }

  @Get('service-income')
  @ApiOperation({ summary: 'Get Service Income Report' })
  getServiceIncome(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getServiceIncomeReport(companyId, query);
  }

  @Get('service-income/export')
  @ApiOperation({ summary: 'Export Service Income Report' })
  async exportServiceIncome(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.reportsService.exportReport(companyId, 'service-income', query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get('expenses')
  @ApiOperation({ summary: 'Get Expense Report' })
  getExpenses(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getExpenseReport(companyId, query);
  }

  @Get('expenses/export')
  @ApiOperation({ summary: 'Export Expense Report' })
  async exportExpenses(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.reportsService.exportReport(companyId, 'expenses', query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get('payments')
  @ApiOperation({ summary: 'Get Payment Report' })
  getPayments(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getPaymentReport(companyId, query);
  }

  @Get('payments/export')
  @ApiOperation({ summary: 'Export Payment Report' })
  async exportPayments(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.reportsService.exportReport(companyId, 'payments', query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get('pending-payments')
  @ApiOperation({ summary: 'Get Pending Payment Report' })
  getPendingPayments(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getPendingPaymentReport(companyId, query);
  }

  @Get('pending-payments/export')
  @ApiOperation({ summary: 'Export Pending Payment Report' })
  async exportPendingPayments(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.reportsService.exportReport(companyId, 'pending-payments', query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get('profit-loss')
  @ApiOperation({ summary: 'Get Profit & Loss Report' })
  getProfitLoss(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getProfitLossReport(companyId, query);
  }

  @Get('profit-loss/export')
  @ApiOperation({ summary: 'Export Profit & Loss Report' })
  async exportProfitLoss(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.reportsService.exportReport(companyId, 'profit-loss', query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get('gst')
  @ApiOperation({ summary: 'Get GST Report' })
  getGst(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reportsService.getGstReport(companyId, query);
  }

  @Get('gst/export')
  @ApiOperation({ summary: 'Export GST Report' })
  async exportGst(
    @CompanyId() companyId: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.reportsService.exportReport(companyId, 'gst', query);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }
}
