import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { AttendanceEnhancedService } from './attendance-enhanced.service';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceEnhancedController {
  constructor(private readonly service: AttendanceEnhancedService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get attendance dashboard stats for a date' })
  getStats(@CompanyId() companyId: string, @Query('date') date?: string) {
    return this.service.getStats(companyId, date);
  }

  @Post('manual-mark')
  @ApiOperation({ summary: 'Manually mark attendance for an employee' })
  manualMark(@CompanyId() companyId: string, @Body() dto: any) {
    return this.service.manualMark(companyId, dto);
  }

  @Post('manual-mark/bulk')
  @ApiOperation({ summary: 'Bulk mark attendance for multiple employees' })
  manualMarkBulk(@CompanyId() companyId: string, @Body() dto: { employeeIds: string[]; [key: string]: any }) {
    return this.service.manualMarkBulk(companyId, dto.employeeIds || [], dto);
  }
}
