import { IsOptional, IsString, IsIn } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateEmployeeStatusDto {
  @ApiPropertyOptional({
    enum: ['ACTIVE', 'INACTIVE', 'Active', 'Inactive'],
    example: 'ACTIVE',
    description: 'Employee status',
  })
  @IsOptional()
  @IsString()
  @IsIn(['ACTIVE', 'INACTIVE', 'Active', 'Inactive'])
  status?: string;

  @ApiPropertyOptional({ example: true, description: 'Direct boolean status' })
  @IsOptional()
  isActive?: boolean;
}
