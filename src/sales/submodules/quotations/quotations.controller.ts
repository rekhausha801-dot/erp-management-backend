import { Roles } from '../../../common/decorators/roles.decorator';
import { Role } from '../../../common/enums/role.enum';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SalesStatus } from '@prisma/client';
import { CompanyId } from '../../../common/decorators/company-id.decorator';
import { CreateQuotationDto } from '../../dto/create-quotation.dto';
import { QuerySalesDto } from '../../dto/query-sales.dto';
import { QuotationsService } from './quotations.service';

@ApiTags('Sales - Quotations')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.ACCOUNTANT)
@Controller('sales/quotations')
export class QuotationsController {
  constructor(private readonly quotationsService: QuotationsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a sales quotation' })
  create(@CompanyId() companyId: string, @Body() dto: CreateQuotationDto) {
    return this.quotationsService.create(companyId, dto);
  }

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get quotation dashboard summary' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.quotationsService.getDashboardSummary(companyId);
  }

  @Get()
  @ApiOperation({ summary: 'List sales quotations' })
  findAll(@CompanyId() companyId: string, @Query() query: QuerySalesDto) {
    return this.quotationsService.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get quotation by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.quotationsService.findOne(companyId, id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update quotation status' })
  updateStatus(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('status') status: SalesStatus,
  ) {
    return this.quotationsService.updateStatus(companyId, id, status);
  }

  @Patch(':id/send')
  @ApiOperation({ summary: 'Send quotation to customer' })
  sendQuotation(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.quotationsService.sendQuotation(companyId, id);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve quotation' })
  approveQuotation(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.quotationsService.approveQuotation(companyId, id);
  }

  @Patch(':id/reject')
  @ApiOperation({ summary: 'Reject quotation' })
  rejectQuotation(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.quotationsService.rejectQuotation(companyId, id);
  }

  @Post(':id/create-service-order')
  @ApiOperation({ summary: 'Create service order from approved quotation' })
  createServiceOrder(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.quotationsService.createServiceOrder(companyId, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete quotation' })
  remove(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.quotationsService.remove(companyId, id);
  }
}
