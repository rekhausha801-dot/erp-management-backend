import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { CreateDesignationDto } from './dto/create-designation.dto';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { QueryEmployeeDto } from './dto/query-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UpdateEmployeeStatusDto } from './dto/update-employee-status.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Employees & HR')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly prisma: PrismaService,
  ) {}

  private async resolveCompanyId(companyId?: string, req?: any): Promise<string> {
    const candidateId = companyId || req?.headers?.['x-company-id'];
    if (candidateId) {
      const exists = await this.prisma.company.findUnique({ where: { id: candidateId } });
      if (exists) return exists.id;
    }
    const defaultCompany = await this.prisma.company.findFirst();
    if (defaultCompany) return defaultCompany.id;

    const created = await this.prisma.company.create({
      data: {
        id: candidateId || 'comp-default',
        name: 'Service ERP Enterprise',
        email: 'admin@service-erp.local',
        phone: '9876543210',
        isActive: true,
      },
    });
    return created.id;
  }

  @Public()
  @Get('dashboard/summary')
  @ApiOperation({ summary: 'Get employee management dashboard summary counts' })
  async getDashboardSummary(
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.getDashboardSummary(resolvedCompanyId);
  }

  @Public()
  @Get('summary')
  @ApiOperation({ summary: 'Get employee summary counts (alias for dashboard/summary)' })
  async getSummary(
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.getDashboardSummary(resolvedCompanyId);
  }

  @Public()
  @Get('export')
  @ApiOperation({ summary: 'Export employees data to CSV/Excel' })
  async exportEmployees(
    @CompanyId() companyId: string,
    @Query() query: QueryEmployeeDto,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    const data = await this.employeesService.exportEmployees(resolvedCompanyId, query);

    // Generate CSV string
    if (data.length === 0) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="employees.csv"');
      return res.send('Employee ID,Employee Name,Email,Phone,Department,Designation,Branch,Joining Date,Status\n');
    }

    const headers = Object.keys(data[0]);
    const csvRows = [headers.join(',')];
    for (const row of data) {
      const values = headers.map((header) => {
        const val = (row as any)[header] ?? '';
        const escaped = String(val).replace(/"/g, '""');
        return `"${escaped}"`;
      });
      csvRows.push(values.join(','));
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="employees_${new Date().toISOString().split('T')[0]}.csv"`);
    return res.send(csvRows.join('\n'));
  }

  @Public()
  @Post()
  @ApiOperation({ summary: 'Create an employee' })
  async create(
    @CompanyId() companyId: string,
    @Body() dto: CreateEmployeeDto,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.create(resolvedCompanyId, dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List employees with pagination and filtering' })
  async findAll(
    @CompanyId() companyId: string,
    @Query() query: QueryEmployeeDto,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.findAll(resolvedCompanyId, query);
  }

  @Public()
  @Post('departments')
  @ApiOperation({ summary: 'Create department' })
  async createDepartment(
    @CompanyId() companyId: string,
    @Body() dto: CreateDepartmentDto,
    @Req() req: any,
  ) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.createDepartment(validCompanyId, dto);
  }

  @Public()
  @Get('departments')
  @ApiOperation({ summary: 'List departments' })
  async findDepartments(@CompanyId() companyId: string, @Req() req: any) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.findDepartments(validCompanyId);
  }

  @Public()
  @Post('designations')
  @ApiOperation({ summary: 'Create designation' })
  async createDesignation(
    @CompanyId() companyId: string,
    @Body() dto: CreateDesignationDto,
    @Req() req: any,
  ) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.createDesignation(validCompanyId, dto);
  }

  @Public()
  @Get('designations')
  @ApiOperation({ summary: 'List designations' })
  async findDesignations(@CompanyId() companyId: string, @Req() req: any) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.findDesignations(validCompanyId);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get employee by ID' })
  async findOne(@CompanyId() companyId: string, @Param('id') id: string, @Req() req: any) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.findOne(validCompanyId, id);
  }

  @Public()
  @Patch(':id')
  @ApiOperation({ summary: 'Update employee' })
  async update(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @Req() req: any,
  ) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.update(validCompanyId, id, dto);
  }

<<<<<<< HEAD
  @Public()
=======
  @Post(':id/biometric')
  @ApiOperation({ summary: 'Register or update employee biometric fingerprint' })
  registerBiometric(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() body: { credentialId: string },
  ) {
    return this.employeesService.registerBiometric(companyId, id, body.credentialId);
  }

>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate / Soft delete employee' })
  async remove(@CompanyId() companyId: string, @Param('id') id: string, @Req() req: any) {
    const validCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.remove(validCompanyId, id);
  }

  @Public()
  @Post(':id/resend-invitation')
  @ApiOperation({ summary: 'Resend login invitation and credentials to employee email' })
  async resendInvitation(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.resendInvitation(resolvedCompanyId, id);
  }

  @Public()
  @Post(':id/reset-password')
  @ApiOperation({ summary: 'Admin reset employee password (link or temporary)' })
  async adminResetPassword(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('mode') mode: 'LINK' | 'TEMPORARY',
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.adminResetPassword(resolvedCompanyId, id, mode || 'LINK');
  }

  @Public()
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update employee active / inactive status' })
  async updateStatus(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() body: UpdateEmployeeStatusDto,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    const active =
      body.isActive !== undefined
        ? body.isActive
        : body.status?.toUpperCase() === 'ACTIVE' || body.status === 'Active';
    return this.employeesService.updateAccountStatus(resolvedCompanyId, id, active);
  }

  @Public()
  @Patch(':id/account-status')
  @ApiOperation({ summary: 'Update employee account active status (enable/disable login)' })
  async updateAccountStatus(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('isActive') isActive: boolean,
    @Req() req: any,
  ) {
    const resolvedCompanyId = await this.resolveCompanyId(companyId, req);
    return this.employeesService.updateAccountStatus(resolvedCompanyId, id, isActive);
  }
}
