import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IntegrationStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';

export class CreateIntegrationDto {
  @ApiProperty({ example: 'REC-7890' })
  @IsString()
  code: string;

  @ApiProperty({ example: 'Payment Gateway Sync' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'Enterprise Core' })
  @IsString()
  category: string;

  @ApiProperty({ example: 'REST API' })
  @IsString()
  type: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'Razorpay' })
  @IsOptional()
  @IsString()
  providerName?: string;

  @ApiPropertyOptional({ example: 'https://api.example.com/health' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  apiUrl?: string;

  @ApiPropertyOptional({ example: 'BEARER' })
  @IsOptional()
  @IsString()
  authType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clientSecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accessToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  webhookUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  connectionSettings?: Record<string, any>;

  @ApiPropertyOptional({ enum: IntegrationStatus, default: IntegrationStatus.PENDING_REVIEW })
  @IsOptional()
  @IsEnum(IntegrationStatus)
  status?: IntegrationStatus;
}

export class UpdateIntegrationDto extends PartialType(CreateIntegrationDto) {}

export class UpdateIntegrationStatusDto {
  @ApiProperty({ enum: IntegrationStatus })
  @IsEnum(IntegrationStatus)
  status: IntegrationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class RejectIntegrationDto {
  @ApiProperty({ example: 'Invalid API endpoint configuration.' })
  @IsString()
  reason: string;
}

export class ExecuteIntegrationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}

export class QueryIntegrationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ enum: IntegrationStatus })
  @IsOptional()
  @IsEnum(IntegrationStatus)
  status?: IntegrationStatus;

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
