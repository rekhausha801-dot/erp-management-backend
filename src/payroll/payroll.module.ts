import { Module } from '@nestjs/common';
import { PayrollService } from './payroll.service';
import { PayrollController } from './payroll.controller';
import { PayslipService } from './payslip.service';
import { PayslipController } from './payslip.controller';

@Module({
  controllers: [PayrollController, PayslipController],
  providers: [PayrollService, PayslipService],
  exports: [PayrollService, PayslipService],
})
export class PayrollModule {}
