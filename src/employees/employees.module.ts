import { Module } from '@nestjs/common';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { MailService } from '../common/services/mail.service';

@Module({
  controllers: [EmployeesController],
  providers: [EmployeesService, MailService],
  exports: [EmployeesService],
})
export class EmployeesModule {}
