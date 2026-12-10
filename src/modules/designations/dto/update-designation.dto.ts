import { IsString, IsOptional, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateDesignationDto {
  @ApiPropertyOptional({ example: 'Senior Service Engineer', description: 'Designation name' })
  @IsString()
  @IsOptional()
  designationName?: string;

  @ApiPropertyOptional({ example: 'cmx0c3jzs0000dbui69llrxkf', description: 'Branch ID' })
  @IsString()
  @IsOptional()
  branchId?: string;

  @ApiPropertyOptional({ example: 'Chennai Branch', description: 'Branch name (alternative to branchId)' })
  @IsString()
  @IsOptional()
  branchName?: string;

  @ApiPropertyOptional({ example: 'cmx087o8v0001xg15puxiqhgi', description: 'Department ID' })
  @IsString()
  @IsOptional()
  departmentId?: string;

  @ApiPropertyOptional({ example: 'Sales', description: 'Department name (alternative to departmentId)' })
  @IsString()
  @IsOptional()
  departmentName?: string;

  @ApiPropertyOptional({
    example: 'Senior',
    enum: ['Junior', 'Mid-Level', 'Senior', 'Team Leader', 'Manager', 'Head'],
    description: 'Designation level',
  })
  @IsString()
  @IsOptional()
  @IsIn(['Junior', 'Mid-Level', 'Senior', 'Team Leader', 'Manager', 'Head'])
  level?: string;

  @ApiPropertyOptional({ example: 'Updated role description', description: 'Job description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: 'ACTIVE',
    enum: ['ACTIVE', 'INACTIVE', 'Active', 'Inactive'],
    description: 'Designation status',
  })
  @IsString()
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE', 'Active', 'Inactive'])
  status?: string;
}
