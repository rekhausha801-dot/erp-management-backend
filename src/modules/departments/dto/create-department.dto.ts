import { IsString, IsNotEmpty, IsOptional, IsNumber, Min, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class CreateDepartmentDto {
  @ApiProperty({ example: 'Service Operations', description: 'Department name' })
  @IsString()
  @IsNotEmpty()
  departmentName: string;

  @ApiPropertyOptional({ example: 'cmwxii4eo000013qel8pw4p43', description: 'Company ID' })
  @IsString()
  @IsOptional()
  companyId?: string;

  @ApiPropertyOptional({ example: 'cmx2swwo70001101hpiy8fe34', description: 'Branch ID' })
  @IsString()
  @IsOptional()
  branchId?: string;

  @ApiPropertyOptional({ example: 'cmx123abc', description: 'Department Head Employee ID' })
  @IsString()
  @IsOptional()
  departmentHeadId?: string;

  @ApiPropertyOptional({ example: 'Suresh R', description: 'Department Head Name' })
  @IsString()
  @IsOptional()
  departmentHeadName?: string;

  @ApiPropertyOptional({ example: 'Manage field service, maintenance, and technical repair teams', description: 'Department description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 1250000, description: 'Monthly budget in currency' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Monthly budget cannot be negative' })
  monthlyBudget?: number;

  @ApiPropertyOptional({ example: 'ACTIVE', enum: ['ACTIVE', 'INACTIVE', 'Active', 'Inactive'], description: 'Department status' })
  @IsString()
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'Active', 'Inactive'])
  status?: string;
}
