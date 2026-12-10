import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RbacService } from './rbac.service';

@Controller('rbac')
@UseGuards(JwtAuthGuard)
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('dashboard-summary')
  getDashboardSummary(@Req() req: any) {
    return this.rbacService.getDashboardSummary(req.user.companyId);
  }

  @Get('matrix')
  getMatrix(@Req() req: any) {
    return this.rbacService.getMatrix(req.user.companyId);
  }

  @Put('matrix')
  saveMatrix(
    @Req() req: any,
    @Body() body: { items: Array<{ moduleKey: string; moduleName: string; scope?: string; role: string; permissions: string[] }> },
  ) {
    return this.rbacService.saveMatrix(req.user.companyId, body.items || []);
  }

  @Post('reset-defaults')
  resetDefaults(@Req() req: any) {
    return this.rbacService.resetDefaults(req.user.companyId);
  }
}
