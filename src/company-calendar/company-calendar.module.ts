import { Module } from '@nestjs/common';
import { CompanyCalendarController } from './company-calendar.controller';
import { CompanyCalendarService } from './company-calendar.service';
import { CompanyEventsController } from './company-events.controller';
import { EmployeeCalendarController } from './employee-calendar.controller';

@Module({
  controllers: [CompanyCalendarController, CompanyEventsController, EmployeeCalendarController],
  providers: [CompanyCalendarService],
  exports: [CompanyCalendarService],
})
export class CompanyCalendarModule {}
