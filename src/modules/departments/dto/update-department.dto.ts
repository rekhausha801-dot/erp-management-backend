import { IsString, IsOptional, IsNumber, Min, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class UpdateDepartmentDto {
  @ApiPropertyOptional({ example: 'Field Engineering', description: 'Department name' })
  @IsString()
  @IsOptional()
  departmentName?: string;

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

  @ApiPropertyOptional({ example: 'Updated department description', description: 'Department description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 1500000, description: 'Monthly budget' })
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
