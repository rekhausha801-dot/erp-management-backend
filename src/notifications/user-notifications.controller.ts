import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { QueryNotificationDto } from './dto/query-notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('User Notifications')
@ApiBearerAuth()
@Controller('user-notifications')
export class UserNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  @ApiOperation({ summary: 'Send an in-app notification to a user' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateNotificationDto,
  ) {
    return this.notificationsService.create(companyId, userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List current user in-app notifications' })
  findMine(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Query() query: QueryNotificationDto,
  ) {
    return this.notificationsService.findMine(companyId, userId, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count' })
  getUnreadCount(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.notificationsService.getUnreadCount(companyId, userId);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.notificationsService.markAllRead(companyId, userId);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  markRead(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markRead(companyId, userId, id);
  }
}
