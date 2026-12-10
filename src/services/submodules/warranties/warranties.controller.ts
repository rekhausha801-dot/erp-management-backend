import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { WarrantiesService } from './warranties.service';

@Controller('warranties')
@UseGuards(JwtAuthGuard)
export class WarrantiesController {
  constructor(private readonly warrantiesService: WarrantiesService) {}

  @Get('dashboard-summary')
  getDashboardSummary(@Req() req: any) {
    return this.warrantiesService.getDashboardSummary(req.user.companyId);
  }

  @Get('check-coverage')
  checkCoverage(
    @Req() req: any,
    @Query('customerId') customerId?: string,
    @Query('serialNumber') serialNumber?: string,
    @Query('serviceOrderId') serviceOrderId?: string,
  ) {
    return this.warrantiesService.checkCoverage(req.user.companyId, {
      customerId,
      serialNumber,
      serviceOrderId,
    });
  }

  @Get('customer/:customerId')
  findByCustomer(@Req() req: any, @Param('customerId') customerId: string) {
    return this.warrantiesService.findByCustomer(req.user.companyId, customerId);
  }

  @Get()
  findAll(@Req() req: any, @Query('status') status?: string, @Query('search') search?: string) {
    return this.warrantiesService.findAll(req.user.companyId, { status, search });
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.warrantiesService.findOne(req.user.companyId, id);
  }

  @Post()
  create(@Req() req: any, @Body() body: any) {
    return this.warrantiesService.create(req.user.companyId, body);
  }

  @Patch(':id')
  update(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.warrantiesService.update(req.user.companyId, id, body);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.warrantiesService.remove(req.user.companyId, id);
  }
}
