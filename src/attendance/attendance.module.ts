import { Module } from '@nestjs/common';
import { AttendanceEnhancedController } from './attendance-enhanced.controller';
import { AttendanceEnhancedService } from './attendance-enhanced.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { RegularizationController } from './regularization.controller';
import { ShiftsController } from './shifts.controller';

@Module({
  controllers: [
    AttendanceEnhancedController,
    ShiftsController,
    RegularizationController,
    AttendanceController,
  ],
  providers: [AttendanceService, AttendanceEnhancedService],
  exports: [AttendanceService, AttendanceEnhancedService],
})
export class AttendanceModule {}
