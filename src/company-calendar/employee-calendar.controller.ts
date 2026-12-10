import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CompanyCalendarService } from './company-calendar.service';
import { QueryCompanyEventDto } from './dto/company-calendar.dto';

@ApiTags('Employee Calendar')
@ApiBearerAuth()
@Controller('employee/calendar')
export class EmployeeCalendarController {
  constructor(private readonly calendarService: CompanyCalendarService) {}

  @Get('events')
  @ApiOperation({ summary: 'List events assigned to the authenticated employee' })
  getEvents(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Query() query: QueryCompanyEventDto,
  ) {
    return this.calendarService.getEmployeeEvents(companyId, userId, query);
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'List upcoming events for the authenticated employee' })
  getUpcoming(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.calendarService.getEmployeeUpcoming(companyId, userId);
  }

  @Get('today')
  @ApiOperation({ summary: 'List today events for the authenticated employee' })
  getToday(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.calendarService.getEmployeeToday(companyId, userId);
  }

  @Get('events/:id')
  @ApiOperation({ summary: 'Get assigned event details by ID' })
  getEventById(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.calendarService.getEmployeeEventById(companyId, userId, id);
  }
}
