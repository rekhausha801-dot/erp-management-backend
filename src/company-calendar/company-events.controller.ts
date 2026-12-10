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
import { CompanyEventStatus } from '@prisma/client';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CompanyCalendarService } from './company-calendar.service';
import {
  CreateCompanyEventDto,
  QueryCompanyEventDto,
  UpdateCompanyEventDto,
} from './dto/company-calendar.dto';

@ApiTags('Company Events')
@ApiBearerAuth()
@Controller('company-events')
export class CompanyEventsController {
  constructor(private readonly calendarService: CompanyCalendarService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get Company Events dashboard summary' })
  getDashboard(@CompanyId() companyId: string) {
    return this.calendarService.getDashboardSummary(companyId);
  }

  @Get('employees')
  @ApiOperation({ summary: 'Get eligible employees for the selected company' })
  getEmployees(@CompanyId() companyId: string) {
    return this.calendarService.getEligibleEmployees(companyId);
  }

  @Get('departments')
  @ApiOperation({ summary: 'Get departments belonging to the selected company' })
  getDepartments(@CompanyId() companyId: string) {
    return this.calendarService.getCompanyDepartments(companyId);
  }

  @Get('my-events')
  @ApiOperation({ summary: 'Return events visible to the logged-in employee' })
  getMyEvents(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Query() query: QueryCompanyEventDto,
  ) {
    return this.calendarService.getEmployeeEvents(companyId, userId, query);
  }

  @Get('my-events/upcoming')
  @ApiOperation({ summary: 'Return upcoming authorized events for the logged-in employee' })
  getMyUpcomingEvents(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.calendarService.getEmployeeUpcoming(companyId, userId);
  }

  @Get('my-events/:id')
  @ApiOperation({ summary: 'Return event details if employee is authorized' })
  getMyEventById(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.calendarService.getEmployeeEventById(companyId, userId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new company event' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateCompanyEventDto,
  ) {
    return this.calendarService.create(companyId, userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all events for the authorized company' })
  findAll(@CompanyId() companyId: string, @Query() query: QueryCompanyEventDto) {
    return this.calendarService.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get event details' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.calendarService.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an event' })
  update(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCompanyEventDto,
  ) {
    return this.calendarService.update(companyId, id, userId, dto);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel an event' })
  cancel(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.calendarService.update(companyId, id, userId, {
      status: CompanyEventStatus.CANCELLED,
    });
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an event' })
  remove(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.calendarService.remove(companyId, id);
  }
}
