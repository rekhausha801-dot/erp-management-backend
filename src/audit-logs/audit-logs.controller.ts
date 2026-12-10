import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AUDIT_ACTIONS, AUDIT_MODULES, AUDIT_STATUSES } from './audit-logs.constants';
import { AuditLogsService } from './audit-logs.service';
import { QueryAuditLogDto } from './dto/audit-log.dto';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get audit logs dashboard summary' })
  getDashboardSummary(
    @CompanyId() companyId: string,
    @Query() query: QueryAuditLogDto,
  ) {
    return this.auditLogsService.getDashboardSummary(companyId, query);
  }

  @Get('modules')
  @ApiOperation({ summary: 'Get supported audit log modules' })
  getModules() {
    return AUDIT_MODULES;
  }

  @Get('actions')
  @ApiOperation({ summary: 'Get supported audit log actions' })
  getActions() {
    return AUDIT_ACTIONS;
  }

  @Get('statuses')
  @ApiOperation({ summary: 'Get supported audit log statuses' })
  getStatuses() {
    return AUDIT_STATUSES;
  }

  @Get('export')
  @ApiOperation({ summary: 'Export audit logs to CSV or PDF' })
  async exportLogs(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Query() query: QueryAuditLogDto,
    @Query('format') format: 'CSV' | 'PDF' = 'CSV',
    @Res() res: Response,
  ) {
    const result = await this.auditLogsService.exportLogs(companyId, userId, query, format);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get()
  @ApiOperation({ summary: 'List audit logs with search, filters, and pagination' })
  findAll(@CompanyId() companyId: string, @Query() query: QueryAuditLogDto) {
    return this.auditLogsService.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get audit log details by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.auditLogsService.findOne(companyId, id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Get entity activity history for an audit log' })
  getEntityHistory(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.auditLogsService.getEntityHistory(companyId, id);
  }
}
