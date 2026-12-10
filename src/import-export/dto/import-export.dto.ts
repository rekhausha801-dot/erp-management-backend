import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ImportExportOperationType, ImportExportStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class QueryImportExportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ImportExportOperationType })
  @IsOptional()
  @IsEnum(ImportExportOperationType)
  operationType?: ImportExportOperationType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  moduleType?: string;

  @ApiPropertyOptional({ enum: ImportExportStatus })
  @IsOptional()
  @IsEnum(ImportExportStatus)
  status?: ImportExportStatus;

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
  processedBy?: string;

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

  @ApiPropertyOptional({ default: 'createdAt' })
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class PreviewImportDto {
  @ApiProperty({ example: 'Employee' })
  @IsString()
  moduleType: string;

  @ApiProperty({ example: 'employees.csv' })
  @IsString()
  fileName: string;

  @ApiPropertyOptional({ example: 'CSV' })
  @IsOptional()
  @IsString()
  fileFormat?: string;

  @ApiProperty({ type: [Object] })
  @IsArray()
  records: Record<string, any>[];
}

export class ConfirmImportDto extends PreviewImportDto {}

export class ExportDataDto {
  @ApiProperty({ example: 'Employee' })
  @IsString()
  moduleType: string;

  @ApiProperty({ example: 'CSV', enum: ['CSV', 'XLSX', 'PDF', 'JSON'] })
  @IsString()
  fileFormat: 'CSV' | 'XLSX' | 'PDF' | 'JSON';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class CreateImportExportJobDto {
  @ApiProperty({ example: 'Nightly Employee Sync' })
  @IsString()
  jobName: string;

  @ApiProperty({ example: 'Employee' })
  @IsString()
  module: string;

  @ApiProperty({ example: 'CSV' })
  @IsString()
  fileFormat: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @ApiPropertyOptional({ default: 'ACTIVE' })
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateImportExportJobDto extends PartialType(CreateImportExportJobDto) {}
