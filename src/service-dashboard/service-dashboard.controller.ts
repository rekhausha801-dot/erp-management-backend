import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { ServiceDashboardService } from './service-dashboard.service';

@ApiTags('Service Dashboard')
@ApiBearerAuth()
@Controller('service-dashboard')
export class ServiceDashboardController {
  constructor(private readonly service: ServiceDashboardService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get Service Management dashboard KPIs' })
  getOverview(@CompanyId() companyId: string) {
    return this.service.getOverview(companyId);
  }

  @Get('monthly-tickets')
  @ApiOperation({ summary: 'Get monthly incoming vs resolved tickets' })
  getMonthlyTickets(@CompanyId() companyId: string) {
    return this.service.getMonthlyTickets(companyId);
  }

  @Get('top-engineers')
  @ApiOperation({ summary: 'Get top field engineers' })
  getTopEngineers(
    @CompanyId() companyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: number,
  ) {
    return this.service.getTopEngineers(companyId, { startDate, endDate, limit });
  }
}
