import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../../../common/decorators/company-id.decorator';
import { CreateTechnicianDto, TechniciansService } from './technicians.service';

@ApiTags('Technicians')
@ApiBearerAuth()
@Controller('technicians')
export class TechniciansController {
  constructor(private readonly techniciansService: TechniciansService) {}

  @Post()
  @ApiOperation({ summary: 'Register an employee as a technician' })
  create(@CompanyId() companyId: string, @Body() dto: CreateTechnicianDto) {
    return this.techniciansService.create(companyId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all technicians' })
  findAll(@CompanyId() companyId: string) {
    return this.techniciansService.findAll(companyId);
  }

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get technician dashboard summary' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.techniciansService.getDashboardSummary(companyId);
  }

  @Get('available')
  @ApiOperation({ summary: 'List available technicians' })
  findAvailable(@CompanyId() companyId: string) {
    return this.techniciansService.findAvailable(companyId);
  }

  @Get('daily-report')
  @ApiOperation({ summary: 'Get daily completed tasks report for all technicians' })
  getDailyReport(@CompanyId() companyId: string, @Query('date') date?: string) {
    return this.techniciansService.getDailyReport(companyId, date);
  }

  @Get(':id/daily-performance')
  @ApiOperation({ summary: 'Get daily performance for a technician' })
  getDailyPerformance(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Query('date') date?: string,
  ) {
    return this.techniciansService.getDailyPerformance(companyId, id, date);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get technician details with performance stats' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.techniciansService.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update technician' })
  update(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateTechnicianDto>,
  ) {
    return this.techniciansService.update(companyId, id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update technician availability status' })
  updateStatus(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('status') status: string,
  ) {
    return this.techniciansService.updateStatus(companyId, id, status);
  }

  @Get(':id/work-orders')
  @ApiOperation({ summary: 'Get work orders assigned to technician' })
  getWorkOrders(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.techniciansService.getWorkOrders(companyId, id);
  }

  @Get(':id/schedules')
  @ApiOperation({ summary: 'Get schedules assigned to technician' })
  getSchedules(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.techniciansService.getSchedules(companyId, id);
  }
}
