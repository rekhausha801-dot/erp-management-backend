import { IsOptional, IsString, IsEnum } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { EmployeeStatus, EmployeeType } from './create-employee.dto';

export class QueryEmployeeDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Search by employee name, employee ID, or email' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by company ID' })
  @IsOptional()
  @IsString()
  companyId?: string;

  @ApiPropertyOptional({ description: 'Filter by branch ID' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Filter by branch name' })
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional({ description: 'Filter by department ID' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Filter by department name' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ description: 'Filter by designation ID' })
  @IsOptional()
  @IsString()
  designationId?: string;

  @ApiPropertyOptional({ description: 'Filter by designation name' })
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional({ enum: EmployeeStatus, description: 'Filter by employee status' })
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ enum: EmployeeType, description: 'Filter by employee type' })
  @IsOptional()
  employeeType?: string;

  @ApiPropertyOptional({ description: 'Filter by joining date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  joiningDate?: string;
}
