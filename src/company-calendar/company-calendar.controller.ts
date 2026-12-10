import {
  Body,
  Controller,
  Delete,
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
import { CompanyCalendarService } from './company-calendar.service';
import {
  CreateCompanyEventDto,
  QueryCompanyEventDto,
  UpdateCompanyEventDto,
} from './dto/company-calendar.dto';

@ApiTags('Company Calendar')
@ApiBearerAuth()
@Controller('company-calendar')
export class CompanyCalendarController {
  constructor(private readonly calendarService: CompanyCalendarService) {}

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get Company Calendar dashboard summary' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.calendarService.getDashboardSummary(companyId);
  }

  @Get('events/export')
  @ApiOperation({ summary: 'Export Company Calendar events to CSV or PDF' })
  async exportEvents(
    @CompanyId() companyId: string,
    @Query() query: QueryCompanyEventDto,
    @Query('format') format: 'CSV' | 'PDF' = 'CSV',
    @Res() res: Response,
  ) {
    const result = await this.calendarService.exportEvents(companyId, query, format);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Post('events')
  @ApiOperation({ summary: 'Create a company calendar event' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateCompanyEventDto,
  ) {
    return this.calendarService.create(companyId, userId, dto);
  }

  @Get('events')
  @ApiOperation({ summary: 'List company calendar events' })
  findAll(@CompanyId() companyId: string, @Query() query: QueryCompanyEventDto) {
    return this.calendarService.findAll(companyId, query);
  }

  @Get('events/:id')
  @ApiOperation({ summary: 'Get company calendar event by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.calendarService.findOne(companyId, id);
  }

  @Patch('events/:id')
  @ApiOperation({ summary: 'Update company calendar event' })
  update(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCompanyEventDto,
  ) {
    return this.calendarService.update(companyId, id, userId, dto);
  }

  @Delete('events/:id')
  @ApiOperation({ summary: 'Delete company calendar event' })
  remove(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.calendarService.remove(companyId, id);
  }
}
