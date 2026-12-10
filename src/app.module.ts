import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import configuration from './config/configuration';
import databaseConfig from './config/database.config';
import { PrismaModule } from './prisma/prisma.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { CompanyGuard } from './common/guards/company.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { AuthModule } from './auth/auth.module';
import { CompaniesModule } from './companies/companies.module';
import { BranchesModule } from './branches/branches.module';
import { AuditModule } from './audit/audit.module';
import { UsersModule } from './users/users.module';
import { EmployeesModule } from './employees/employees.module';
import { AttendanceModule } from './attendance/attendance.module';
import { LeaveModule } from './leave/leave.module';
import { CustomersModule } from './customers/customers.module';
import { SalesModule } from './sales/sales.module';
import { ServicesModule } from './services/services.module';
import { SlaModule } from './sla/sla.module';
import { InventoryModule } from './inventory/inventory.module';
import { MaterialRequestsModule } from './material-requests/material-requests.module';
import { PurchasesModule } from './purchases/purchases.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { PayrollModule } from './payroll/payroll.module';
import { FinanceModule } from './finance/finance.module';
import { InvoicesModule } from './invoices/invoices.module';
import { PaymentsModule } from './payments/payments.module';
import { ExpensesModule } from './expenses/expenses.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { CompanyCalendarModule } from './company-calendar/company-calendar.module';
import { CustomerContactsModule } from './customer-contacts/customer-contacts.module';
import { ServiceDashboardModule } from './service-dashboard/service-dashboard.module';
import { ServiceEnquiriesModule } from './service-enquiries/service-enquiries.module';
import { ImportExportModule } from './import-export/import-export.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ChatModule } from './chat/chat.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsModule } from './settings/settings.module';
<<<<<<< HEAD
import { RbacModule } from './rbac/rbac.module';
import { BranchesModule } from './branches/branches.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { DesignationsModule } from './modules/designations/designations.module';
=======
import { ProductsModule } from './products/products.module';
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration, databaseConfig],
    }),
    PrismaModule,
    AuthModule,
    CompaniesModule,
    BranchesModule,
    AuditModule,
    UsersModule,
    EmployeesModule,
    BranchesModule,
    DepartmentsModule,
    DesignationsModule,
    AttendanceModule,
    LeaveModule,
    CustomersModule,
    SalesModule,
    ServicesModule,
    SlaModule,
    InventoryModule,
    MaterialRequestsModule,
    PurchasesModule,
    SuppliersModule,
    PayrollModule,
    FinanceModule,
    InvoicesModule,
    PaymentsModule,
    ExpensesModule,
    AuditLogsModule,
    CompanyCalendarModule,
    CustomerContactsModule,
    ServiceDashboardModule,
    ServiceEnquiriesModule,
    ImportExportModule,
    IntegrationsModule,
    NotificationsModule,
    ChatModule,
    ReportsModule,
    SettingsModule,
<<<<<<< HEAD
    RbacModule,
=======
    ProductsModule,
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: CompanyGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule {}
