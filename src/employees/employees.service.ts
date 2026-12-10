import {
  BadRequestException,
  ConflictException,
  NotImplementedException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmploymentType, Gender, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../common/services/mail.service';
import { generateTemporaryPassword } from '../common/utils/password-generator.util';
import {
  buildPaginatedResponse,
  buildPaginationQuery,
} from '../common/utils/pagination.util';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { CreateDesignationDto } from './dto/create-designation.dto';
import { CreateEmployeeDto, EmployeeStatus } from './dto/create-employee.dto';
import { QueryEmployeeDto } from './dto/query-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) { }

  public async getValidCompanyId(companyId?: string): Promise<string> {
    if (companyId && !companyId.startsWith('comp-')) {
      const exists = await this.prisma.company.findUnique({ where: { id: companyId } });
      if (exists) return exists.id;
    }
    const defaultCompany = await this.prisma.company.findFirst();
    if (!defaultCompany) {
      throw new BadRequestException('No active company found');
    }
    return defaultCompany.id;
  }

  public async generateEmployeeCode(companyId: string): Promise<string> {
    const employees = await this.prisma.employee.findMany({
      where: { companyId },
      select: { employeeCode: true },
    });

    let maxNum = employees.length;
    employees.forEach((e) => {
      const match = (e.employeeCode || '').match(/EMP-(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });

    let nextNumber = maxNum + 1;
    let candidate = `EMP-${String(nextNumber).padStart(3, '0')}`;

    const existingCodes = new Set(
      employees.map((e) => (e.employeeCode || '').toUpperCase()).filter(Boolean)
    );

    while (existingCodes.has(candidate.toUpperCase())) {
      nextNumber++;
      candidate = `EMP-${String(nextNumber).padStart(3, '0')}`;
    }

    return candidate;
  }

  // Dashboard summary stats
  async getDashboardSummary(companyId: string) {
    const cid = await this.getValidCompanyId(companyId);

    const [totalEmployees, activeEmployees, inactiveEmployees, totalDepartments, totalBranches] =
      await Promise.all([
        this.prisma.employee.count({ where: { companyId: cid, deletedAt: null } }),
        this.prisma.employee.count({ where: { companyId: cid, isActive: true, deletedAt: null } }),
        this.prisma.employee.count({ where: { companyId: cid, isActive: false, deletedAt: null } }),
        this.prisma.department.count({ where: { companyId: cid, deletedAt: null } }),
        this.prisma.branch.count({ where: { companyId: cid, deletedAt: null } }),
      ]);

    return {
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      totalDepartments,
      totalBranches,
    };
  }

  // Format single employee response
  private formatEmployeeResponse(emp: any) {
    const fullName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
    const branchName = emp.branch?.branchName || emp.city || 'Head Office';
    const departmentName = emp.department?.name || 'General';
    const designationName = emp.designation?.name || 'Staff';
    const status = emp.isActive ? 'Active' : 'Inactive';
    const joiningDate = emp.joiningDate
      ? emp.joiningDate instanceof Date
        ? emp.joiningDate.toISOString().split('T')[0]
        : String(emp.joiningDate).split('T')[0]
      : '';

    return {
      id: emp.id,
      employeeId: emp.employeeCode,
      employeeCode: emp.employeeCode,
      firstName: emp.firstName,
      lastName: emp.lastName || '',
      fullName,
      name: fullName,
      email: emp.email,
      phone: emp.phone || '',
      gender: emp.gender || null,
      dateOfBirth: emp.dateOfBirth
        ? emp.dateOfBirth instanceof Date
          ? emp.dateOfBirth.toISOString().split('T')[0]
          : String(emp.dateOfBirth).split('T')[0]
        : null,
      joiningDate,
      hireDate: joiningDate,
      employmentType: emp.employmentType || 'FULL_TIME',
      employeeType: emp.employmentType || 'FULL_TIME',
      status,
      isActive: emp.isActive,
      basicSalary: emp.basicSalary ? Number(emp.basicSalary) : 0,
      salary: emp.basicSalary ? `₹${Number(emp.basicSalary).toLocaleString()}` : '₹0',
      address: emp.address || '',
      city: emp.city || '',
      state: emp.state || '',
      country: emp.country || '',
      zipCode: emp.zipCode || '',
      bankName: emp.bankName || '',
      bankAccount: emp.bankAccount || '',
      bankAccountNumber: emp.bankAccount || '',
      bankIfsc: emp.bankIfsc || '',
      panNumber: emp.panNumber || '',
      aadharNumber: emp.aadharNumber || '',
      emergencyContact: emp.emergencyContact || '',
      emergencyPhone: emp.emergencyPhone || '',
      userId: emp.userId || null,
      companyId: emp.companyId,
      company: emp.company ? { id: emp.company.id, name: emp.company.name } : null,
      branchId: emp.branchId || null,
      branch: emp.branch
        ? {
          id: emp.branch.id,
          branchCode: emp.branch.branchCode,
          branchName: emp.branch.branchName,
          name: emp.branch.branchName,
          location: emp.branch.location,
        }
        : { name: branchName },
      branchName,
      departmentId: emp.departmentId || null,
      department: emp.department
        ? {
          id: emp.department.id,
          code: emp.department.code,
          name: emp.department.name,
        }
        : { name: departmentName },
      departmentName,
      designationId: emp.designationId || null,
      designation: emp.designation
        ? {
          id: emp.designation.id,
          code: emp.designation.code,
          name: emp.designation.name,
          level: emp.designation.level,
        }
        : { name: designationName },
      designationName,
      managerId: emp.managerId || null,
      reportingManagerId: emp.managerId || null,
      reportingManager: emp.manager
        ? {
          id: emp.manager.id,
          employeeCode: emp.manager.employeeCode,
          fullName: `${emp.manager.firstName} ${emp.manager.lastName || ''}`.trim(),
          name: `${emp.manager.firstName} ${emp.manager.lastName || ''}`.trim(),
          email: emp.manager.email,
        }
        : null,
      createdAt: emp.createdAt,
      updatedAt: emp.updatedAt,
    };
  }

  // Create an employee
  async create(companyId: string, dto: CreateEmployeeDto) {
    const cid = await this.getValidCompanyId(dto.companyId || companyId);

    // 1. Validate Company
    const company = await this.prisma.company.findUnique({ where: { id: cid } });
    if (!company) {
      throw new NotFoundException(`Company with ID "${cid}" not found`);
    }

    // 2. Resolve Branch (if provided)
    let branchId = dto.branchId;
    if (!branchId && dto.branchName && dto.branchName !== 'All Branches') {
      const b = await this.prisma.branch.findFirst({
        where: {
          companyId: cid,
          branchName: { equals: dto.branchName.trim(), mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (b) branchId = b.id;
    }

    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, companyId: cid, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException('Branch does not belong to the selected company');
      }
      if (branch.status === 'Inactive' || !branch.isActive) {
        throw new BadRequestException('Cannot assign an inactive branch to an employee');
      }
    }

    // 3. Resolve Department (if provided)
    let departmentId = dto.departmentId;
    if (!departmentId && dto.departmentName && dto.departmentName !== 'All Departments') {
      const d = await this.prisma.department.findFirst({
        where: {
          companyId: cid,
          name: { equals: dto.departmentName.trim(), mode: 'insensitive' },
          deletedAt: null,
          ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
        },
      });
      if (d) departmentId = d.id;
    }

    if (departmentId) {
      const dept = await this.prisma.department.findFirst({
        where: { id: departmentId, companyId: cid, deletedAt: null },
      });
      if (!dept) {
        throw new BadRequestException('Department does not belong to the selected company');
      }
      if (branchId && dept.branchId && dept.branchId !== branchId) {
        throw new BadRequestException('Department does not belong to the selected branch');
      }
      if (dept.status === 'INACTIVE' || !dept.isActive) {
        throw new BadRequestException('Cannot assign an inactive department to an employee');
      }
    }

    // 4. Resolve Designation (if provided)
    let designationId = dto.designationId;
    if (!designationId && dto.designationName && dto.designationName !== 'All Designations') {
      const des = await this.prisma.designation.findFirst({
        where: {
          companyId: cid,
          name: { equals: dto.designationName.trim(), mode: 'insensitive' },
          deletedAt: null,
          ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
          ...(departmentId ? { OR: [{ departmentId }, { departmentId: null }] } : {}),
        },
      });
      if (des) designationId = des.id;
    }

    if (designationId) {
      const des = await this.prisma.designation.findFirst({
        where: { id: designationId, companyId: cid, deletedAt: null },
      });
      if (!des) {
        throw new BadRequestException('Designation does not belong to the selected company');
      }
      if (des.status === 'INACTIVE' || !des.isActive) {
        throw new BadRequestException('Cannot assign an inactive designation to an employee');
      }
    }

    // 5. Resolve Reporting Manager (if provided)
    let managerId = dto.reportingManagerId || dto.managerId;
    if (managerId) {
      const mgr = await this.prisma.employee.findFirst({
        where: { id: managerId, companyId: cid, deletedAt: null, isActive: true },
      });
      if (!mgr) {
        throw new BadRequestException('Selected reporting manager not found or inactive');
      }
    }

    // 6. Resolve Names & Employee Code
    const rawCode = dto.employeeCode || dto.employeeId;
    const employeeCode = rawCode ? rawCode.trim() : await this.generateEmployeeCode(cid);

    let firstName = dto.firstName;
    let lastName = dto.lastName || '';
    if (!lastName && dto.fullName) {
      const parts = dto.fullName.trim().split(' ');
      firstName = parts[0];
      lastName = parts.slice(1).join(' ');
    }

    // Check unique employee code
    const existingCode = await this.prisma.employee.findFirst({
      where: {
        companyId: cid,
        employeeCode: { equals: employeeCode, mode: 'insensitive' },
        deletedAt: null,
      },
    });
    if (existingCode) {
      throw new ConflictException(`Employee with code "${employeeCode}" already exists`);
    }

    // Check unique email
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existingEmail = await this.prisma.employee.findFirst({
      where: {
        companyId: cid,
        email: { equals: normalizedEmail, mode: 'insensitive' },
        deletedAt: null,
      },
    });
    if (existingEmail) {
      throw new ConflictException(`Employee with email "${dto.email}" already exists`);
    }

    // Determine status & dates
    const isEmpActive =
      dto.status === 'INACTIVE' || dto.status === 'Inactive' || dto.status === EmployeeStatus.INACTIVE
        ? false
        : true;

    const joiningDate = dto.joiningDate || dto.hireDate ? new Date(dto.joiningDate || dto.hireDate!) : new Date();

    // Map EmploymentType
    let empType: EmploymentType = EmploymentType.FULL_TIME;
    const rawType = (dto.employmentType || dto.employeeType || 'FULL_TIME').toUpperCase();
    if (rawType.includes('PART')) empType = EmploymentType.PART_TIME;
    else if (rawType.includes('CONTRACT')) empType = EmploymentType.CONTRACT;
    else if (rawType.includes('INTERN')) empType = EmploymentType.INTERN;

    // Check / create User account
    const temporaryPassword = generateTemporaryPassword(12);
    const hashedPassword = await bcrypt.hash(temporaryPassword, 12);

    const createdEmployee = await this.prisma.$transaction(async (tx) => {
      // Find if user already exists
      const existingUser = await tx.user.findFirst({
        where: {
          OR: [{ email: normalizedEmail }, { loginId: employeeCode }],
        },
        include: { employee: true },
      });

      // If user exists and is already linked to an active employee, throw conflict
      if (existingUser && existingUser.employee && !existingUser.employee.deletedAt) {
        throw new ConflictException(
          `User account "${normalizedEmail}" is already linked to employee ${existingUser.employee.employeeCode}`
        );
      }

      // If user exists but is linked to a soft-deleted employee, disconnect the old soft-deleted employee
      if (existingUser && existingUser.employee && existingUser.employee.deletedAt) {
        await tx.employee.update({
          where: { id: existingUser.employee.id },
          data: { userId: null },
        });
      }

      let userId: string;

      if (!existingUser) {
        const newUser = await tx.user.create({
          data: {
            email: normalizedEmail,
            loginId: employeeCode,
            password: hashedPassword,
            firstName,
            lastName,
            phone: dto.phone || null,
            isActive: isEmpActive,
            mustChangePassword: true,
          },
        });
        userId = newUser.id;
      } else {
        const updatedUser = await tx.user.update({
          where: { id: existingUser.id },
          data: {
            loginId: employeeCode,
            isActive: isEmpActive,
          },
        });
        userId = updatedUser.id;
      }

      // Link UserCompany
      const userCompany = await tx.userCompany.findUnique({
        where: { userId_companyId: { userId, companyId: cid } },
      });
      if (!userCompany) {
        await tx.userCompany.create({
          data: {
            userId,
            companyId: cid,
            role: Role.EMPLOYEE,
            isActive: isEmpActive,
          },
        });
      }

      // Create Employee
      const emp = await tx.employee.create({
        data: {
          companyId: cid,
          userId,
          employeeCode,
          firstName,
          lastName,
          email: normalizedEmail,
          phone: dto.phone || null,
          gender: dto.gender as Gender | undefined,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          joiningDate,
          branchId: branchId || null,
          departmentId: departmentId || null,
          designationId: designationId || null,
          managerId: managerId || null,
          basicSalary: dto.basicSalary ?? dto.salary ?? 0,
          employmentType: empType,
          isActive: isEmpActive,
          address: dto.address || null,
          city: dto.city || null,
          state: dto.state || null,
          zipCode: dto.zipCode || null,
          emergencyContact: dto.emergencyContact || null,
          emergencyPhone: dto.emergencyPhone || null,
          bankAccount: dto.bankAccountNumber || dto.bankAccount || null,
          bankName: dto.bankName || null,
          bankIfsc: dto.bankIfsc || null,
          panNumber: dto.panNumber || null,
          aadharNumber: dto.aadharNumber || null,
        },
        include: {
          company: { select: { id: true, name: true } },
          branch: true,
          department: true,
          designation: true,
          manager: { select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true } },
        },
      });

      return emp;
    });

    // Send credentials email in background
    this.mailService
      .sendEmployeeCredentials({
        to: normalizedEmail,
        employeeName: `${firstName} ${lastName}`.trim(),
        employeeId: employeeCode,
        loginId: employeeCode,
        temporaryPassword,
      })
      .catch((e) => console.warn('Could not send welcome email:', e.message));

    return this.formatEmployeeResponse(createdEmployee);
  }

  // Find all employees with search & filters
  async findAll(companyId: string, query: QueryEmployeeDto) {
    const cid = await this.getValidCompanyId(query.companyId || companyId);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.EmployeeWhereInput = {
      companyId: cid,
      deletedAt: null,
    };

    // Filter by Branch
    if (query.branchId && query.branchId !== 'All Branches') {
      where.branchId = query.branchId;
    } else if (query.branch && query.branch !== 'All Branches') {
      where.OR = [
        { branch: { branchName: { equals: query.branch, mode: 'insensitive' } } },
        { city: { equals: query.branch, mode: 'insensitive' } },
      ];
    }

    // Filter by Department
    if (query.departmentId && query.departmentId !== 'All Departments') {
      where.departmentId = query.departmentId;
    } else if (query.department && query.department !== 'All Departments') {
      where.department = { name: { equals: query.department, mode: 'insensitive' } };
    }

    // Filter by Designation
    if (query.designationId && query.designationId !== 'All Designations') {
      where.designationId = query.designationId;
    } else if (query.designation && query.designation !== 'All Designations') {
      where.designation = { name: { equals: query.designation, mode: 'insensitive' } };
    }

    // Filter by Status
    if (query.status && query.status !== 'All Status') {
      const active = query.status.toUpperCase() === 'ACTIVE' || query.status === 'Active';
      where.isActive = active;
    }

    // Filter by Joining Date
    if (query.joiningDate) {
      const parsedDate = new Date(query.joiningDate);
      if (!isNaN(parsedDate.getTime())) {
        const start = new Date(parsedDate.setHours(0, 0, 0, 0));
        const end = new Date(parsedDate.setHours(23, 59, 59, 999));
        where.joiningDate = { gte: start, lte: end };
      }
    }

    // Search term
    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.AND = [
        {
          OR: [
            { firstName: { contains: term, mode: 'insensitive' } },
            { lastName: { contains: term, mode: 'insensitive' } },
            { employeeCode: { contains: term, mode: 'insensitive' } },
            { email: { contains: term, mode: 'insensitive' } },
            { phone: { contains: term, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          company: { select: { id: true, name: true } },
          branch: true,
          department: true,
          designation: true,
          manager: { select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true } },
        },
      }),
      this.prisma.employee.count({ where }),
    ]);

    const formatted = items.map((emp) => this.formatEmployeeResponse(emp));

    return {
      data: formatted,
      items: formatted,
      meta: {
        total,
        totalRecords: total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

<<<<<<< HEAD
  // Find single employee by ID
  async findOne(companyId: string, id: string) {
    const cid = await this.getValidCompanyId(companyId);

    const employee = await this.prisma.employee.findFirst({
      where: {
        OR: [{ id }, { employeeCode: id }],
        companyId: cid,
        deletedAt: null,
      },
      include: {
        company: { select: { id: true, name: true } },
        branch: true,
        department: true,
        designation: true,
        manager: { select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true } },
        subordinates: {
          where: { isActive: true, deletedAt: null },
          select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    if (!employee) {
      throw new NotFoundException(`Employee with ID "${id}" not found`);
    }

    return this.formatEmployeeResponse(employee);
  }

  // Update employee
  async update(companyId: string, id: string, dto: UpdateEmployeeDto) {
    const cid = await this.getValidCompanyId(dto.companyId || companyId);

    const existing = await this.prisma.employee.findFirst({
      where: {
        OR: [{ id }, { employeeCode: id }],
        companyId: cid,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Employee with ID "${id}" not found`);
    }

    // Validate Branch
    let branchId = dto.branchId !== undefined ? dto.branchId : existing.branchId;
    if (dto.branchName && dto.branchName !== 'All Branches') {
      const b = await this.prisma.branch.findFirst({
        where: {
          companyId: cid,
          branchName: { equals: dto.branchName.trim(), mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (b) branchId = b.id;
    }

    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, companyId: cid, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException('Branch does not belong to the selected company');
      }
      if (branch.status === 'Inactive' || !branch.isActive) {
        throw new BadRequestException('Cannot assign an inactive branch to an employee');
      }
    }

    // Validate Department
    let departmentId = dto.departmentId !== undefined ? dto.departmentId : existing.departmentId;
    if (dto.departmentName && dto.departmentName !== 'All Departments') {
      const d = await this.prisma.department.findFirst({
        where: {
          companyId: cid,
          name: { equals: dto.departmentName.trim(), mode: 'insensitive' },
          deletedAt: null,
          ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
        },
      });
      if (d) departmentId = d.id;
    }

    if (departmentId) {
      const dept = await this.prisma.department.findFirst({
        where: { id: departmentId, companyId: cid, deletedAt: null },
      });
      if (!dept) {
        throw new BadRequestException('Department does not belong to the selected company');
      }
      if (branchId && dept.branchId && dept.branchId !== branchId) {
        throw new BadRequestException('Department does not belong to the selected branch');
      }
      if (dept.status === 'INACTIVE' || !dept.isActive) {
        throw new BadRequestException('Cannot assign an inactive department to an employee');
      }
    }

    // Validate Designation
    let designationId = dto.designationId !== undefined ? dto.designationId : existing.designationId;
    if (dto.designationName && dto.designationName !== 'All Designations') {
      const des = await this.prisma.designation.findFirst({
        where: {
          companyId: cid,
          name: { equals: dto.designationName.trim(), mode: 'insensitive' },
          deletedAt: null,
          ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
          ...(departmentId ? { OR: [{ departmentId }, { departmentId: null }] } : {}),
        },
      });
      if (des) designationId = des.id;
    }

    if (designationId) {
      const des = await this.prisma.designation.findFirst({
        where: { id: designationId, companyId: cid, deletedAt: null },
      });
      if (!des) {
        throw new BadRequestException('Designation does not belong to the selected company');
      }
      if (des.status === 'INACTIVE' || !des.isActive) {
        throw new BadRequestException('Cannot assign an inactive designation to an employee');
      }
    }

    // Validate Manager
    let managerId =
      dto.reportingManagerId !== undefined
        ? dto.reportingManagerId
        : dto.managerId !== undefined
          ? dto.managerId
          : existing.managerId;

    if (managerId) {
      if (managerId === existing.id) {
        throw new BadRequestException('An employee cannot report to themselves');
      }
      const mgr = await this.prisma.employee.findFirst({
        where: { id: managerId, companyId: cid, deletedAt: null, isActive: true },
      });
      if (!mgr) {
        throw new BadRequestException('Selected reporting manager not found or inactive');
      }
    }

    // Check duplicate email
    if (dto.email && dto.email.trim().toLowerCase() !== existing.email.toLowerCase()) {
      const dup = await this.prisma.employee.findFirst({
        where: {
          companyId: cid,
          email: { equals: dto.email.trim().toLowerCase(), mode: 'insensitive' },
          id: { not: existing.id },
          deletedAt: null,
        },
      });
      if (dup) {
        throw new ConflictException(`Employee with email "${dto.email}" already exists`);
      }
    }

    const dataToUpdate: Prisma.EmployeeUpdateInput = {};
    if (dto.firstName) dataToUpdate.firstName = dto.firstName;
    if (dto.lastName !== undefined) dataToUpdate.lastName = dto.lastName;
    if (dto.email) dataToUpdate.email = dto.email.trim().toLowerCase();
    if (dto.phone !== undefined) dataToUpdate.phone = dto.phone;
    if (dto.address !== undefined) dataToUpdate.address = dto.address;
    if (dto.city !== undefined) dataToUpdate.city = dto.city;
    if (dto.state !== undefined) dataToUpdate.state = dto.state;
    if (dto.zipCode !== undefined) dataToUpdate.zipCode = dto.zipCode;
    if (dto.dateOfBirth) dataToUpdate.dateOfBirth = new Date(dto.dateOfBirth);
    if (dto.joiningDate || dto.hireDate) {
      dataToUpdate.joiningDate = new Date(dto.joiningDate || dto.hireDate!);
    }
    if (dto.salary !== undefined || dto.basicSalary !== undefined) {
      dataToUpdate.basicSalary = dto.basicSalary ?? dto.salary;
    }
    if (dto.employmentType || dto.employeeType) {
      const rawType = (dto.employmentType || dto.employeeType!).toUpperCase();
      if (rawType.includes('PART')) dataToUpdate.employmentType = EmploymentType.PART_TIME;
      else if (rawType.includes('CONTRACT')) dataToUpdate.employmentType = EmploymentType.CONTRACT;
      else if (rawType.includes('INTERN')) dataToUpdate.employmentType = EmploymentType.INTERN;
      else dataToUpdate.employmentType = EmploymentType.FULL_TIME;
    }
    if (dto.status !== undefined) {
      const isAct = dto.status === 'Active' || dto.status === 'ACTIVE' || dto.status === EmployeeStatus.ACTIVE;
      dataToUpdate.isActive = isAct;
    }

    dataToUpdate.branch = branchId ? { connect: { id: branchId } } : { disconnect: true };
    dataToUpdate.department = departmentId ? { connect: { id: departmentId } } : { disconnect: true };
    dataToUpdate.designation = designationId ? { connect: { id: designationId } } : { disconnect: true };
    dataToUpdate.manager = managerId ? { connect: { id: managerId } } : { disconnect: true };

    const updated = await this.prisma.employee.update({
      where: { id: existing.id },
      data: dataToUpdate,
      include: {
        company: { select: { id: true, name: true } },
        branch: true,
        department: true,
        designation: true,
        manager: { select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true } },
      },
    });

    return this.formatEmployeeResponse(updated);
  }

  // Soft delete employee
=======
  async registerBiometric(companyId: string, id: string, _credentialId: string) {
    await this.findOne(companyId, id);
    throw new NotImplementedException(
      'Biometric registration is disabled until biometric columns are added to the Employee database schema.',
    );
  }

>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  async remove(companyId: string, id: string) {
    const cid = await this.getValidCompanyId(companyId);

<<<<<<< HEAD
    const existing = await this.prisma.employee.findFirst({
      where: {
        OR: [{ id }, { employeeCode: id }],
        companyId: cid,
        deletedAt: null,
      },
=======
  async createDepartment(companyId: string, dto: CreateDepartmentDto) {
    const existing = await this.prisma.department.findFirst({
      where: { companyId, branchId: null, name: dto.name },
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
    });

    if (!existing) {
      throw new NotFoundException(`Employee with ID "${id}" not found`);
    }

    await this.prisma.employee.update({
      where: { id: existing.id },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    // Also deactivate associated user if present
    if (existing.userId) {
      await this.prisma.user.update({
        where: { id: existing.userId },
        data: { isActive: false },
      }).catch(() => null);
    }

    return {
      success: true,
      message: `Employee "${existing.firstName} ${existing.lastName}" has been successfully deactivated`,
      id: existing.id,
    };
  }

  // Update status (Active / Inactive)
  async updateAccountStatus(companyId: string, id: string, isActive: boolean) {
    const cid = await this.getValidCompanyId(companyId);

    const existing = await this.prisma.employee.findFirst({
      where: {
        OR: [{ id }, { employeeCode: id }],
        companyId: cid,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Employee with ID "${id}" not found`);
    }

    const updated = await this.prisma.employee.update({
      where: { id: existing.id },
      data: { isActive },
      include: {
        company: { select: { id: true, name: true } },
        branch: true,
        department: true,
        designation: true,
      },
    });

    if (existing.userId) {
      await this.prisma.user.update({
        where: { id: existing.userId },
        data: { isActive },
      }).catch(() => null);
    }

    return this.formatEmployeeResponse(updated);
  }

  // Resend invitation
  async resendInvitation(companyId: string, id: string) {
    const employee = await this.findOne(companyId, id);
    const temporaryPassword = generateTemporaryPassword(12);
    const hashedPassword = await bcrypt.hash(temporaryPassword, 12);

    if (employee.userId) {
      await this.prisma.user.update({
        where: { id: employee.userId },
        data: { password: hashedPassword, mustChangePassword: true },
      });
    }

    const emailRes = await this.mailService.sendEmployeeCredentials({
      to: employee.email,
      employeeName: employee.fullName,
      employeeId: employee.employeeCode,
      loginId: employee.employeeCode,
      temporaryPassword,
    });

    return {
      success: emailRes.success,
      message: emailRes.success
        ? 'Login credentials resent successfully'
        : 'Failed to send credentials email',
    };
  }

  // Admin reset password
  async adminResetPassword(companyId: string, id: string, mode: 'LINK' | 'TEMPORARY') {
    const employee = await this.findOne(companyId, id);
    const temporaryPassword = generateTemporaryPassword(12);
    const hashedPassword = await bcrypt.hash(temporaryPassword, 12);

    if (employee.userId) {
      await this.prisma.user.update({
        where: { id: employee.userId },
        data: { password: hashedPassword, mustChangePassword: true },
      });
    }

    return {
      success: true,
      mode,
      temporaryPassword: mode === 'TEMPORARY' ? temporaryPassword : undefined,
      message: 'Password reset successful',
    };
  }

  // Reuse existing departments & designations methods for legacy endpoints
  async findDepartments(companyId: string) {
    const cid = await this.getValidCompanyId(companyId);
    return this.prisma.department.findMany({
      where: { companyId: cid, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

<<<<<<< HEAD
=======
  async createDesignation(companyId: string, dto: CreateDesignationDto) {
    const existing = await this.prisma.designation.findFirst({
      where: { companyId, branchId: null, departmentId: null, name: dto.name },
    });
    if (existing) {
      throw new ConflictException('Designation already exists');
    }
    return this.prisma.designation.create({
      data: { companyId, name: dto.name, description: dto.description },
    });
  }

>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  async findDesignations(companyId: string) {
    const cid = await this.getValidCompanyId(companyId);
    return this.prisma.designation.findMany({
      where: { companyId: cid, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  async createDepartment(companyId: string, dto: CreateDepartmentDto) {
    const cid = await this.getValidCompanyId(companyId);
    return this.prisma.department.create({
      data: {
        companyId: cid,
        name: dto.name,
        description: dto.description,
      },
    });
  }

  async createDesignation(companyId: string, dto: CreateDesignationDto) {
    const cid = await this.getValidCompanyId(companyId);
    return this.prisma.designation.create({
      data: {
        companyId: cid,
        name: dto.name,
        description: dto.description,
      },
    });
  }

  // Export to Excel / CSV dataset
  async exportEmployees(companyId: string, query: QueryEmployeeDto) {
    const res = await this.findAll(companyId, { ...query, limit: 10000, page: 1 });
    return res.data.map((e) => ({
      'Employee ID': e.employeeId,
      'Employee Name': e.fullName,
      'Email': e.email,
      'Phone': e.phone,
      'Department': e.departmentName,
      'Designation': e.designationName,
      'Branch': e.branchName,
      'Joining Date': e.joiningDate,
      'Status': e.status,
    }));
  }
}
