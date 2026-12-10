import {
  IsString,
  IsEmail,
  IsOptional,
  IsEnum,
  IsNumber,
  IsDateString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum EmployeeType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  CONTRACT = 'CONTRACT',
}

export enum EmployeeStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  TERMINATED = 'TERMINATED',
  ON_LEAVE = 'ON_LEAVE',
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

export class CreateEmployeeDto {
  @ApiPropertyOptional({ example: 'EMP-001', description: 'Employee code (auto-generated if omitted)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  employeeCode?: string;

  @ApiPropertyOptional({ example: 'EMP-001', description: 'Alternative alias for employeeCode' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  employeeId?: string;

  @ApiProperty({ example: 'Ramesh', description: 'First name of the employee' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @ApiPropertyOptional({ example: 'Kumar', description: 'Last name of the employee' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional({ example: 'Ramesh Kumar', description: 'Full name of employee (convenience field)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fullName?: string;

  @ApiProperty({ example: 'ramesh.kumar@servicepro.com', description: 'Employee email address' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({ example: '+91 98401 23456', description: 'Employee phone number' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ enum: Gender, description: 'Employee gender' })
  @IsOptional()
  gender?: Gender | string;

  @ApiPropertyOptional({ example: '1992-05-14', description: 'Date of birth (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ example: '2026-01-01', description: 'Date of joining / hiring (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  joiningDate?: string;

  @ApiPropertyOptional({ example: '2026-01-01', description: 'Alternative for joiningDate' })
  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @ApiPropertyOptional({ example: 'cmwxii4eo000013qel8pw4p43', description: 'Company ID' })
  @IsOptional()
  @IsString()
  companyId?: string;

  @ApiPropertyOptional({ example: 'cmx0c3jzs0000dbui69llrxkf', description: 'Branch ID' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ example: 'Chennai Branch', description: 'Branch name (alternative)' })
  @IsOptional()
  @IsString()
  branchName?: string;

  @ApiPropertyOptional({ example: 'cmx087o8v0001xg15puxiqhgi', description: 'Department ID' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ example: 'Service', description: 'Department name (alternative)' })
  @IsOptional()
  @IsString()
  departmentName?: string;

  @ApiPropertyOptional({ example: 'cmx087ocv000hxg15qndk7dl6', description: 'Designation ID' })
  @IsOptional()
  @IsString()
  designationId?: string;

  @ApiPropertyOptional({ example: 'Technician', description: 'Designation name (alternative)' })
  @IsOptional()
  @IsString()
  designationName?: string;

  @ApiPropertyOptional({ example: 'uuid-reporting-manager-id', description: 'Reporting Manager ID' })
  @IsOptional()
  @IsString()
  reportingManagerId?: string;

  @ApiPropertyOptional({ example: 'uuid-manager-id', description: 'Manager ID (alternative)' })
  @IsOptional()
  @IsString()
  managerId?: string;

  @ApiPropertyOptional({ example: 45000, description: 'Basic monthly salary in INR' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  salary?: number;

  @ApiPropertyOptional({ example: 45000, description: 'Basic monthly salary (alternative)' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  basicSalary?: number;

  @ApiPropertyOptional({ enum: EmployeeType, default: EmployeeType.FULL_TIME, description: 'Type of employment' })
  @IsOptional()
  employeeType?: EmployeeType | string;

  @ApiPropertyOptional({ example: 'FULL_TIME', description: 'Employment type (alternative)' })
  @IsOptional()
  @IsString()
  employmentType?: string;

  @ApiPropertyOptional({ enum: EmployeeStatus, default: EmployeeStatus.ACTIVE, description: 'Employee status' })
  @IsOptional()
  status?: EmployeeStatus | string;

  @ApiPropertyOptional({ example: '123 Anna Salai, Chennai', description: 'Residential address' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiPropertyOptional({ example: 'Chennai', description: 'City' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Tamil Nadu', description: 'State' })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({ example: '600002', description: 'Zip / Postal Code' })
  @IsOptional()
  @IsString()
  zipCode?: string;

  @ApiPropertyOptional({ example: 'Jane Doe - +919876543211', description: 'Emergency contact details' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  emergencyContact?: string;

  @ApiPropertyOptional({ example: '+919876543211', description: 'Emergency phone number' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  emergencyPhone?: string;

  @ApiPropertyOptional({ example: '123456789012', description: 'Bank account number' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  bankAccountNumber?: string;

  @ApiPropertyOptional({ example: '123456789012', description: 'Bank account number (alternative)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  bankAccount?: string;

  @ApiPropertyOptional({ example: 'State Bank of India', description: 'Bank name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @ApiPropertyOptional({ example: 'SBIN0001234', description: 'Bank IFSC Code' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  bankIfsc?: string;

  @ApiPropertyOptional({ example: 'ABCDE1234F', description: 'PAN card number' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  panNumber?: string;

  @ApiPropertyOptional({ example: '123456789012', description: 'Aadhar card number' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  aadharNumber?: string;
}
