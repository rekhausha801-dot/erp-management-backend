import { Module } from '@nestjs/common';
import { ServiceEnquiriesController } from './service-enquiries.controller';
import { ServiceEnquiriesService } from './service-enquiries.service';

@Module({
  controllers: [ServiceEnquiriesController],
  providers: [ServiceEnquiriesService],
  exports: [ServiceEnquiriesService],
})
export class ServiceEnquiriesModule {}
