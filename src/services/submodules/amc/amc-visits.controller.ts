import { Body, Controller, Delete, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { AmcVisitsService } from './amc-visits.service';

@Controller('amc-visits')
@UseGuards(JwtAuthGuard)
export class AmcVisitsController {
  constructor(private readonly amcVisitsService: AmcVisitsService) {}

  @Get()
  findAll(@Req() req: any, @Query('technicianId') technicianId?: string, @Query('status') status?: string) {
    return this.amcVisitsService.findAll(req.user.companyId, { technicianId, status });
  }

  @Get(':visitId')
  findOne(@Req() req: any, @Param('visitId') visitId: string) {
    return this.amcVisitsService.findOne(req.user.companyId, visitId);
  }

  @Patch(':visitId')
  update(@Req() req: any, @Param('visitId') visitId: string, @Body() body: any) {
    return this.amcVisitsService.update(req.user.companyId, visitId, body);
  }

  @Delete(':visitId')
  remove(@Req() req: any, @Param('visitId') visitId: string) {
    return this.amcVisitsService.remove(req.user.companyId, visitId);
  }
}
