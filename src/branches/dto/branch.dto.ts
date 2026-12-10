import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateBranchDto {
  @IsString()
  @IsOptional()
  branchCode?: string;

  @IsString()
  @IsNotEmpty()
  branchName: string;

  @IsString()
  @IsOptional()
  companyId?: string;

  @IsString()
  @IsOptional()
  @IsIn(['HEAD_OFFICE', 'BRANCH'])
  branchType?: string;

  @IsString()
  @IsNotEmpty()
  location: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  contactNumber?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  branchManagerId?: string;

  @IsString()
  @IsOptional()
  branchManagerName?: string;

  @IsString()
  @IsOptional()
  branchManager?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Active', 'Inactive'])
  status?: string;
}

export class UpdateBranchDto {
  @IsString()
  @IsOptional()
  branchName?: string;

  @IsString()
  @IsOptional()
  branchType?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  contactNumber?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  branchManagerId?: string;

  @IsString()
  @IsOptional()
  branchManagerName?: string;

  @IsString()
  @IsOptional()
  branchManager?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Active', 'Inactive'])
  status?: string;
}

export class UpdateBranchStatusDto {
  @IsBoolean()
  isActive: boolean;
}

