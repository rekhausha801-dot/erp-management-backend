import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../../../common/decorators/company-id.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import {
  CreateServiceScheduleDto,
  RescheduleServiceDto,
  ServiceSchedulesService,
} from './service-schedules.service';

@ApiTags('Service Schedules')
@ApiBearerAuth()
@Controller('service-schedules')
export class ServiceSchedulesController {
  constructor(private readonly schedulesService: ServiceSchedulesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a service schedule' })
  create(@CompanyId() companyId: string, @Body() dto: CreateServiceScheduleDto) {
    return this.schedulesService.create(companyId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all service schedules' })
  findAll(@CompanyId() companyId: string) {
    return this.schedulesService.findAll(companyId);
  }

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get service schedule dashboard summary' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.schedulesService.getDashboardSummary(companyId);
  }

  @Get('calendar')
  @ApiOperation({ summary: 'Get service schedules for calendar view' })
  getCalendar(@CompanyId() companyId: string) {
    return this.schedulesService.getCalendar(companyId);
  }

  @Get('my-schedule')
  @ApiOperation({ summary: 'Get logged-in employee service schedules' })
  findMySchedule(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.schedulesService.findMySchedule(companyId, userId);
  }

  @Get('availability')
  @ApiOperation({ summary: 'Check employee availability for a date' })
  getAvailability(@CompanyId() companyId: string) {
    return this.schedulesService.getAvailability(companyId);
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'Get upcoming service schedules' })
  getUpcoming(@CompanyId() companyId: string) {
    return this.schedulesService.getUpcoming(companyId);
  }

  @Get('overdue')
  @ApiOperation({ summary: 'Get overdue service schedules' })
  getOverdue(@CompanyId() companyId: string) {
    return this.schedulesService.getOverdue(companyId);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Get schedule reschedule history' })
  getHistory(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.schedulesService.getHistory(companyId, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get service schedule by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.schedulesService.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update service schedule' })
  update(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateServiceScheduleDto>,
  ) {
    return this.schedulesService.update(companyId, id, dto);
  }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule service' })
  reschedule(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: RescheduleServiceDto,
  ) {
    return this.schedulesService.reschedule(companyId, id, dto);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel service schedule' })
  cancel(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.schedulesService.cancel(companyId, id);
  }
}
