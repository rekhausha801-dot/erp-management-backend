import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ServiceDashboardService } from './service-dashboard.service';

@ApiTags('Service Work Orders')
@ApiBearerAuth()
@Controller('service-work-orders')
export class ServiceWorkOrdersController {
  constructor(private readonly service: ServiceDashboardService) {}

  @Get('sla-summary')
  @ApiOperation({ summary: 'Get SLA summary' })
  getSlaSummary(@CompanyId() companyId: string) {
    return this.service.getOverview(companyId);
  }

  @Get()
  @ApiOperation({ summary: 'List live dispatch work orders' })
  list(
    @CompanyId() companyId: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listWorkOrders(companyId, { status, search, page, limit });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get work order by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.service.getWorkOrder(companyId, id);
  }

  @Patch(':id/assign-technician')
  @ApiOperation({ summary: 'Assign technician to work order' })
  assignTechnician(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('technicianId') technicianId: string,
  ) {
    return this.service.assignTechnician(companyId, id, technicianId);
  }

  @Patch(':id/accept')
  @ApiOperation({ summary: 'Technician accepts work order' })
  accept(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.service.updateWorkOrderStatus(companyId, id, 'ACCEPTED');
  }

  @Patch(':id/start')
  @ApiOperation({ summary: 'Technician starts work order' })
  start(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.service.updateWorkOrderStatus(companyId, id, 'IN_PROGRESS');
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Technician completes work order' })
  complete(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.service.updateWorkOrderStatus(companyId, id, 'COMPLETED');
  }
}
