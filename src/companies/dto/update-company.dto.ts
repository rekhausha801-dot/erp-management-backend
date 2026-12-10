import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { CreateCompanyDto } from './create-company.dto';

export class UpdateCompanyDto extends PartialType(CreateCompanyDto) {
  @IsOptional() @IsString() alternatePhone?: string;
  @IsOptional() @IsString() alternateEmail?: string;
  @IsOptional() @IsString() panNumber?: string;
  @IsOptional() @IsString() cinNumber?: string;
  @IsOptional() @IsString() msmeNumber?: string;
  @IsOptional() @IsString() gstRegDate?: string;
  @IsOptional() @IsString() gstState?: string;
  @IsOptional() @IsString() registeredAddress?: string;
  @IsOptional() @IsString() officeAddress?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional() @IsString() financialYearStart?: string;
  @IsOptional() @IsString() dateFormat?: string;
  @IsOptional() @IsString() numberFormat?: string;
  @IsOptional() @IsString() defaultLanguage?: string;
  @IsOptional() @IsString() weekStartDay?: string;
  @IsOptional() @IsString() workingDays?: string;
  @IsOptional() @IsString() workingHours?: string;
  @IsOptional() @IsString() invoicePrefix?: string;
  @IsOptional() @IsString() invoiceNumbering?: string;
  @IsOptional() @IsBoolean() showLogoOnInvoices?: boolean;
  @IsOptional() @IsBoolean() showCompanyDetailsOnReports?: boolean;
  @IsOptional() @IsString() invoiceFooter?: string;
  @IsOptional() @IsString() defaultInvoiceTemplate?: string;
  @IsOptional() @IsString() defaultDocLanguage?: string;
  @IsOptional() @IsString() signatoryName?: string;
}
