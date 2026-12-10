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
import { NotificationConfigStatus, NotificationDeliveryChannel } from '@prisma/client';
import type { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateNotificationConfigDto,
  QueryNotificationConfigDto,
  RejectNotificationConfigDto,
  UpdateNotificationConfigDto,
  UpdateNotificationConfigStatusDto,
} from './dto/notification-config.dto';
import { NotificationConfigService } from './notification-config.service';
import { NOTIFICATION_TYPES, TRIGGER_EVENT_LIST } from './notification-events.constants';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly configService: NotificationConfigService) {}

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get notification dashboard summary counts' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.configService.getDashboardSummary(companyId);
  }

  @Get('types')
  @ApiOperation({ summary: 'Get supported notification types' })
  getTypes() {
    return NOTIFICATION_TYPES;
  }

  @Get('trigger-events')
  @ApiOperation({ summary: 'Get supported notification trigger events' })
  getTriggerEvents() {
    return TRIGGER_EVENT_LIST;
  }

  @Get('filters')
  @ApiOperation({ summary: 'Get available filter options for notifications' })
  getFilters() {
    return {
      types: NOTIFICATION_TYPES,
      triggerEvents: TRIGGER_EVENT_LIST,
      statuses: Object.values(NotificationConfigStatus),
      deliveryChannels: Object.values(NotificationDeliveryChannel),
    };
  }

  @Get('export/excel')
  @ApiOperation({ summary: 'Export notification configurations to Excel (CSV)' })
  async exportExcel(
    @CompanyId() companyId: string,
    @Query() query: QueryNotificationConfigDto,
    @Res() res: Response,
  ) {
    const buffer = await this.configService.exportExcel(companyId, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="notifications-export.csv"');
    res.send(buffer);
  }

  @Get('export/pdf')
  @ApiOperation({ summary: 'Export notification configurations to PDF' })
  async exportPdf(
    @CompanyId() companyId: string,
    @Query() query: QueryNotificationConfigDto,
    @Res() res: Response,
  ) {
    const buffer = await this.configService.exportPdf(companyId, query);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="notifications-report.pdf"');
    res.send(buffer);
  }

  @Post()
  @ApiOperation({ summary: 'Create a notification configuration' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateNotificationConfigDto,
  ) {
    return this.configService.create(companyId, userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List notification configurations' })
  findAll(
    @CompanyId() companyId: string,
    @Query() query: QueryNotificationConfigDto,
  ) {
    return this.configService.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get notification configuration by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.configService.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update notification configuration' })
  update(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateNotificationConfigDto,
  ) {
    return this.configService.update(companyId, id, userId, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update notification configuration status' })
  updateStatus(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateNotificationConfigStatusDto,
  ) {
    return this.configService.updateStatus(companyId, id, userId, dto.status);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve notification configuration' })
  approve(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: string,
    @Param('id') id: string,
  ) {
    return this.configService.approve(companyId, id, userId, userRole);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject notification configuration' })
  reject(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: string,
    @Param('id') id: string,
    @Body() dto: RejectNotificationConfigDto,
  ) {
    return this.configService.reject(companyId, id, userId, userRole, dto.reason);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete notification configuration' })
  remove(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.configService.remove(companyId, id, userId);
  }
}
