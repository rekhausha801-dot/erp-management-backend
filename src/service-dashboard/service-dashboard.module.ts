import { Module } from '@nestjs/common';
import { ServiceDashboardController } from './service-dashboard.controller';
import { ServiceDashboardService } from './service-dashboard.service';
import { ServiceWorkOrdersController } from './service-work-orders.controller';

@Module({
  controllers: [ServiceDashboardController, ServiceWorkOrdersController],
  providers: [ServiceDashboardService],
  exports: [ServiceDashboardService],
})
export class ServiceDashboardModule {}
