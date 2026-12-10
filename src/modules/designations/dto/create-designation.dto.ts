import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDesignationDto {
  @ApiProperty({ example: 'Service Manager', description: 'Designation name / job title' })
  @IsString()
  @IsNotEmpty()
  designationName: string;

  @ApiPropertyOptional({ example: 'cmwxii4eo000013qel8pw4p43', description: 'Company ID' })
  @IsString()
  @IsOptional()
  companyId?: string;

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
    example: 'Manager',
    enum: ['Junior', 'Mid-Level', 'Senior', 'Team Leader', 'Manager', 'Head'],
    description: 'Designation level',
  })
  @IsString()
  @IsOptional()
  @IsIn(['Junior', 'Mid-Level', 'Senior', 'Team Leader', 'Manager', 'Head'])
  level?: string;

  @ApiPropertyOptional({
    example: 'Directs overall service department delivery and technician scheduling',
    description: 'Job description',
  })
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
