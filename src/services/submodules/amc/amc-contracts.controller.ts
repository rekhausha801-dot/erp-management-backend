import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { AmcContractsService } from './amc-contracts.service';
import { AmcVisitsService } from './amc-visits.service';

@Controller('amc-contracts')
@UseGuards(JwtAuthGuard)
export class AmcContractsController {
  constructor(
    private readonly amcContractsService: AmcContractsService,
    private readonly amcVisitsService: AmcVisitsService,
  ) {}

  @Get('dashboard-summary')
  getDashboardSummary(@Req() req: any) {
    return this.amcContractsService.getDashboardSummary(req.user.companyId);
  }

  @Get()
  findAll(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('contractType') contractType?: string,
    @Query('customerId') customerId?: string,
    @Query('search') search?: string,
  ) {
    return this.amcContractsService.findAll(req.user.companyId, { status, contractType, customerId, search });
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.amcContractsService.findOne(req.user.companyId, id);
  }

  @Post()
  create(@Req() req: any, @Body() body: any) {
    return this.amcContractsService.create(req.user.companyId, body);
  }

  @Patch(':id')
  update(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.amcContractsService.update(req.user.companyId, id, body);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.amcContractsService.remove(req.user.companyId, id);
  }

  @Post(':id/renew')
  renew(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.amcContractsService.renew(req.user.companyId, id, body);
  }

  @Post(':id/visits')
  createVisit(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.amcVisitsService.createForContract(req.user.companyId, id, body);
  }

  @Get(':id/visits')
  findVisits(@Req() req: any, @Param('id') id: string) {
    return this.amcVisitsService.findByContract(req.user.companyId, id);
  }
}
