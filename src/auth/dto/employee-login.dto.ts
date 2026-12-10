import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class EmployeeLoginDto {
  @ApiProperty({ example: 'EMP001', description: 'Employee Login ID, Employee Code, or Email' })
  @IsString()
  @IsNotEmpty()
  loginId: string;

  @ApiProperty({ example: 'TempPass@123' })
  @IsString()
  @IsNotEmpty()
  password: string;

  @ApiPropertyOptional({ description: 'Selected company ID if multi-company' })
  @IsOptional()
  @IsString()
  companyId?: string;
}
