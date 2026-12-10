import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  NotificationConfigStatus,
  NotificationDeliveryChannel,
  NotificationRecipientType,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateNotificationConfigDto {
  @ApiProperty({ example: 'NOT-1001' })
  @IsString()
  code: string;

  @ApiProperty({ example: 'New User Registration Alert' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'User Activity' })
  @IsString()
  type: string;

  @ApiPropertyOptional({ example: 'Notifies admins when a new user registers.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'USER_REGISTERED' })
  @IsString()
  triggerEvent: string;

  @ApiPropertyOptional({ enum: NotificationRecipientType, default: NotificationRecipientType.ROLE_BASED })
  @IsOptional()
  @IsEnum(NotificationRecipientType)
  recipientType?: NotificationRecipientType;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recipientIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roleIds?: string[];

  @ApiPropertyOptional({ enum: NotificationDeliveryChannel, default: NotificationDeliveryChannel.IN_APP })
  @IsOptional()
  @IsEnum(NotificationDeliveryChannel)
  deliveryChannel?: NotificationDeliveryChannel;

  @ApiPropertyOptional({ example: 'Welcome to Service ERP' })
  @IsOptional()
  @IsString()
  emailSubject?: string;

  @ApiProperty({ example: 'User {{name}} has been registered.' })
  @IsString()
  messageTemplate: string;

  @ApiPropertyOptional({ enum: NotificationConfigStatus, default: NotificationConfigStatus.ACTIVE })
  @IsOptional()
  @IsEnum(NotificationConfigStatus)
  status?: NotificationConfigStatus;
}

export class UpdateNotificationConfigDto extends PartialType(CreateNotificationConfigDto) {}

export class UpdateNotificationConfigStatusDto {
  @ApiProperty({ enum: NotificationConfigStatus })
  @IsEnum(NotificationConfigStatus)
  status: NotificationConfigStatus;
}

export class RejectNotificationConfigDto {
  @ApiProperty({ example: 'Template needs clearer wording.' })
  @IsString()
  reason: string;
}

export class QueryNotificationConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notificationType?: string;

  @ApiPropertyOptional({ enum: NotificationConfigStatus })
  @IsOptional()
  @IsEnum(NotificationConfigStatus)
  status?: NotificationConfigStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  triggerEvent?: string;

  @ApiPropertyOptional({ enum: NotificationDeliveryChannel })
  @IsOptional()
  @IsEnum(NotificationDeliveryChannel)
  deliveryChannel?: NotificationDeliveryChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  createdFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  createdTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  updatedBy?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @ApiPropertyOptional({ default: 'updatedAt' })
  @IsOptional()
  @IsString()
  sortBy?: string = 'updatedAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}
