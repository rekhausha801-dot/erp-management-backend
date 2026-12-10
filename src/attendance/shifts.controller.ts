import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { AttendanceEnhancedService } from './attendance-enhanced.service';

@ApiTags('Shifts')
@ApiBearerAuth()
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly service: AttendanceEnhancedService) {}

  @Get()
  @ApiOperation({ summary: 'List company shifts' })
  list(@CompanyId() companyId: string) {
    return this.service.listShifts(companyId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a shift' })
  create(@CompanyId() companyId: string, @Body() dto: any) {
    return this.service.createShift(companyId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a shift' })
  update(@CompanyId() companyId: string, @Param('id') id: string, @Body() dto: any) {
    return this.service.updateShift(companyId, id, dto);
  }
}
