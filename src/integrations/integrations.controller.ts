import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateIntegrationDto,
  ExecuteIntegrationDto,
  QueryIntegrationDto,
  RejectIntegrationDto,
  UpdateIntegrationDto,
  UpdateIntegrationStatusDto,
} from './dto/integration.dto';
import { INTEGRATION_CATEGORIES, INTEGRATION_TYPES } from './integrations.constants';
import { IntegrationsService } from './integrations.service';

@ApiTags('Integrations')
@ApiBearerAuth()
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get integrations dashboard summary counts' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.integrationsService.getDashboardSummary(companyId);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Get supported integration categories' })
  getCategories() {
    return INTEGRATION_CATEGORIES;
  }

  @Get('types')
  @ApiOperation({ summary: 'Get supported integration types' })
  getTypes() {
    return INTEGRATION_TYPES;
  }

  @Get('export')
  @ApiOperation({ summary: 'Export integrations to CSV' })
  async exportCsv(
    @CompanyId() companyId: string,
    @Query() query: QueryIntegrationDto,
    @Res() res: Response,
  ) {
    const buffer = await this.integrationsService.exportCsv(companyId, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="integrations-export.csv"');
    res.send(buffer);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new integration' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateIntegrationDto,
  ) {
    return this.integrationsService.create(companyId, userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List integrations with search, filters, and pagination' })
  findAll(
    @CompanyId() companyId: string,
    @Query() query: QueryIntegrationDto,
  ) {
    return this.integrationsService.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get integration details by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.integrationsService.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update integration' })
  update(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateIntegrationDto,
  ) {
    return this.integrationsService.update(companyId, id, userId, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update integration status' })
  updateStatus(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateIntegrationStatusDto,
  ) {
    return this.integrationsService.updateStatus(companyId, id, userId, dto.status, dto.reason);
  }

  @Post(':id/test-connection')
  @ApiOperation({ summary: 'Test configured integration API connection' })
  testConnection(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.testConnection(companyId, id, userId);
  }

  @Post(':id/execute')
  @ApiOperation({ summary: 'Execute configured integration' })
  execute(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: ExecuteIntegrationDto,
  ) {
    return this.integrationsService.execute(companyId, id, userId, dto);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve integration' })
  approve(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.approve(companyId, id, userId, userRole);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject integration' })
  reject(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: string,
    @Param('id') id: string,
    @Body() dto: RejectIntegrationDto,
  ) {
    return this.integrationsService.reject(companyId, id, userId, userRole, dto.reason);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Get integration status history' })
  getHistory(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.integrationsService.getHistory(companyId, id);
  }

  @Get(':id/logs')
  @ApiOperation({ summary: 'Get integration execution, test, and audit logs' })
  getLogs(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.integrationsService.getLogs(companyId, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete integration' })
  remove(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.remove(companyId, id, userId);
  }
}
