import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateServiceEnquiryDto,
  QueryServiceEnquiryDto,
  UpdateServiceEnquiryDto,
} from './dto/service-enquiry.dto';
import { ServiceEnquiriesService } from './service-enquiries.service';

@ApiTags('Service Enquiries')
@ApiBearerAuth()
@Controller('service-enquiries')
export class ServiceEnquiriesController {
  constructor(private readonly service: ServiceEnquiriesService) {}

  @Get('export')
  @ApiOperation({ summary: 'Export service enquiries to Excel/CSV or PDF' })
  async exportEnquiries(
    @CompanyId() companyId: string,
    @Query() query: QueryServiceEnquiryDto,
    @Query('format') format: 'excel' | 'pdf' = 'excel',
    @Res() res: Response,
  ) {
    const result = await this.service.exportEnquiries(companyId, query, format);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Post()
  @ApiOperation({ summary: 'Create a service enquiry' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateServiceEnquiryDto,
  ) {
    return this.service.create(companyId, userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List service enquiries' })
  findAll(@CompanyId() companyId: string, @Query() query: QueryServiceEnquiryDto) {
    return this.service.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get service enquiry by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.service.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update service enquiry' })
  update(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateServiceEnquiryDto,
  ) {
    return this.service.update(companyId, id, dto);
  }

  @Patch(':id/assign')
  @ApiOperation({ summary: 'Assign service enquiry to employee' })
  assign(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('assignedTo') assignedTo: string,
  ) {
    return this.service.assign(companyId, id, assignedTo);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve service enquiry' })
  approve(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.service.approve(companyId, id);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject service enquiry' })
  reject(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('reason') reason: string,
  ) {
    return this.service.reject(companyId, id, reason);
  }

  @Post(':id/convert-to-service-request')
  @ApiOperation({ summary: 'Convert approved enquiry to Service Request' })
  convertToServiceRequest(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.service.convertToServiceRequest(companyId, id, userId);
  }
}
