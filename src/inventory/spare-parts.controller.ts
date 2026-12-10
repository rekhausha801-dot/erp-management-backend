import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SparePartsService } from './spare-parts.service';

@Controller('inventory')
@UseGuards(JwtAuthGuard)
export class SparePartsController {
  constructor(private readonly sparePartsService: SparePartsService) {}

  @Get('dashboard')
  getDashboard(@Req() req: any) {
    return this.sparePartsService.getDashboard(req.user.companyId);
  }

  @Get('spare-parts')
  findAll(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.sparePartsService.findAll(req.user.companyId, { category, status, search });
  }

  @Get('spare-parts/:id')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.sparePartsService.findOne(req.user.companyId, id);
  }

  @Post('spare-parts')
  create(@Req() req: any, @Body() body: any) {
    return this.sparePartsService.create(req.user.companyId, body);
  }

  @Patch('spare-parts/:id')
  update(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.sparePartsService.update(req.user.companyId, id, body);
  }

  @Delete('spare-parts/:id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.sparePartsService.remove(req.user.companyId, id);
  }

  @Get('stock-in')
  getStockInList(@Req() req: any) {
    return this.sparePartsService.getStockInList(req.user.companyId);
  }

  @Post('stock-in')
  stockIn(@Req() req: any, @Body() body: any) {
    if (body.supplier || body.partName || body.grnNo) {
      return this.sparePartsService.createStockIn(req.user.companyId, body);
    }
    return this.sparePartsService.stockIn(req.user.companyId, body);
  }

  @Get('stock-out')
  getStockOutList(@Req() req: any) {
    return this.sparePartsService.getStockOutList(req.user.companyId);
  }

  @Post('stock-out')
  stockOut(@Req() req: any, @Body() body: any) {
    if (body.technician || body.partName || body.issueNo) {
      return this.sparePartsService.createStockOut(req.user.companyId, body);
    }
    return this.sparePartsService.stockOut(req.user.companyId, body);
  }

  @Get('low-stock')
  getLowStock(@Req() req: any) {
    return this.sparePartsService.getLowStock(req.user.companyId);
  }

  @Get('out-of-stock')
  getOutOfStock(@Req() req: any) {
    return this.sparePartsService.getOutOfStock(req.user.companyId);
  }

  @Get('stock-adjustments')
  getAdjustments(@Req() req: any) {
    return this.sparePartsService.getAdjustments(req.user.companyId);
  }

  @Post('stock-adjustments')
  createAdjustment(@Req() req: any, @Body() body: any) {
    return this.sparePartsService.createAdjustment(req.user.companyId, req.user.userId || req.user.id, body);
  }

  @Get('service-parts-usage')
  getServicePartsUsage(@Req() req: any) {
    return this.sparePartsService.getServicePartsUsage(req.user.companyId);
  }

  @Get('service-parts-usage/technician/:employeeId')
  getUsageByTechnician(@Req() req: any, @Param('employeeId') employeeId: string) {
    return this.sparePartsService.getServicePartsUsage(req.user.companyId, { technicianId: employeeId });
  }

  @Get('service-parts-usage/service-order/:orderId')
  getUsageByServiceOrder(@Req() req: any, @Param('orderId') orderId: string) {
    return this.sparePartsService.getServicePartsUsage(req.user.companyId, { serviceOrderId: orderId });
  }

  @Post('service-parts-usage')
  createServicePartsUsage(@Req() req: any, @Body() body: any) {
    return this.sparePartsService.createServicePartsUsage(req.user.companyId, body);
  }
}
