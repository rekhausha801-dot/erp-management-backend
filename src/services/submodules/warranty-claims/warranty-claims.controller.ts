import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { WarrantyClaimsService } from './warranty-claims.service';

@Controller('warranty-claims')
@UseGuards(JwtAuthGuard)
export class WarrantyClaimsController {
  constructor(private readonly warrantyClaimsService: WarrantyClaimsService) {}

  @Get('dashboard-summary')
  getDashboardSummary(@Req() req: any) {
    return this.warrantyClaimsService.getDashboardSummary(req.user.companyId);
  }

  @Get()
  findAll(@Req() req: any, @Query('status') status?: string, @Query('search') search?: string) {
    return this.warrantyClaimsService.findAll(req.user.companyId, { status, search });
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.warrantyClaimsService.findOne(req.user.companyId, id);
  }

  @Post()
  create(@Req() req: any, @Body() body: any) {
    return this.warrantyClaimsService.create(req.user.companyId, req.user.userId || req.user.id, body);
  }

  @Patch(':id')
  update(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.warrantyClaimsService.update(req.user.companyId, id, body);
  }

  @Patch(':id/status')
  updateStatus(@Req() req: any, @Param('id') id: string, @Body() body: { status: string; remarks?: string }) {
    return this.warrantyClaimsService.updateStatus(req.user.companyId, id, req.user.userId || req.user.id, body);
  }

  @Post(':id/approve')
  approve(@Req() req: any, @Param('id') id: string, @Body() body: { remarks?: string }) {
    return this.warrantyClaimsService.approve(req.user.companyId, id, req.user.userId || req.user.id, body);
  }

  @Post(':id/reject')
  reject(@Req() req: any, @Param('id') id: string, @Body() body: { remarks?: string }) {
    return this.warrantyClaimsService.reject(req.user.companyId, id, req.user.userId || req.user.id, body);
  }

  @Post(':id/assign-technician')
  assignTechnician(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { technicianId: string; technicianName?: string; createWorkOrder?: boolean; remarks?: string },
  ) {
    return this.warrantyClaimsService.assignTechnician(req.user.companyId, id, req.user.userId || req.user.id, body);
  }

  @Get(':id/history')
  getHistory(@Req() req: any, @Param('id') id: string) {
    return this.warrantyClaimsService.getHistory(req.user.companyId, id);
  }
}
