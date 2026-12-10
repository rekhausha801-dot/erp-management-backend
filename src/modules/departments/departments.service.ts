import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { QueryDepartmentDto } from './dto/query-department.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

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

  private async generateDepartmentCode(companyId: string): Promise<string> {
    const departments = await this.prisma.department.findMany({
      where: { companyId },
      select: { code: true },
    });

    let nextNumber = departments.length + 1;
    let candidate = `DEP-${String(nextNumber).padStart(2, '0')}`;

    const existingCodes = new Set(
      departments.map((d) => (d.code || '').toUpperCase()).filter(Boolean)
    );

    while (existingCodes.has(candidate.toUpperCase())) {
      nextNumber++;
      candidate = `DEP-${String(nextNumber).padStart(2, '0')}`;
    }

    return candidate;
  }

  async create(companyId: string, dto: CreateDepartmentDto) {
    const cid = await this.getValidCompanyId(dto.companyId || companyId);

    // 1. Validate Company
    const company = await this.prisma.company.findUnique({ where: { id: cid } });
    if (!company) {
      throw new NotFoundException(`Company with ID ${cid} not found`);
    }

    // 2. Validate Branch (if provided)
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, companyId: cid, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException(`Branch does not belong to the selected company`);
      }
    }

    // 3. Resolve / Validate Department Head
    let headId = dto.departmentHeadId;
    if (!headId && dto.departmentHeadName) {
      const emp = await this.prisma.employee.findFirst({
        where: {
          companyId: cid,
          OR: [
            { firstName: { contains: dto.departmentHeadName, mode: 'insensitive' } },
            { lastName: { contains: dto.departmentHeadName, mode: 'insensitive' } },
          ],
        },
      });
      if (emp) headId = emp.id;
    }

    if (headId) {
      const headEmployee = await this.prisma.employee.findFirst({
        where: { id: headId, companyId: cid },
      });
      if (!headEmployee) {
        throw new BadRequestException(`Department head employee does not belong to the selected company`);
      }
    }

    // 4. Check for duplicate department name within company & branch
    const existing = await this.prisma.department.findFirst({
      where: {
        companyId: cid,
        branchId: dto.branchId || null,
        name: { equals: dto.departmentName.trim(), mode: 'insensitive' },
        deletedAt: null,
      },
    });

    if (existing) {
      throw new ConflictException(
        `Department "${dto.departmentName}" already exists for this company and branch`
      );
    }

    // 5. Generate Department Code
    const departmentCode = await this.generateDepartmentCode(cid);

    const normalizedStatus = (dto.status || 'ACTIVE').toUpperCase();

    const created = await this.prisma.department.create({
      data: {
        code: departmentCode,
        name: dto.departmentName.trim(),
        companyId: cid,
        branchId: dto.branchId || null,
        managerId: headId || null,
        description: dto.description || null,
        monthlyBudget: dto.monthlyBudget !== undefined ? new Prisma.Decimal(dto.monthlyBudget) : new Prisma.Decimal(0),
        status: normalizedStatus,
        isActive: normalizedStatus === 'ACTIVE',
      },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
        manager: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        _count: {
          select: { employees: true },
        },
      },
    });

    return this.formatDepartmentResponse(created);
  }

  async findAll(companyId: string, query: QueryDepartmentDto) {
    const cid = await this.getValidCompanyId(query.companyId || companyId);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.DepartmentWhereInput = {
      companyId: cid,
      deletedAt: null,
    };

    if (query.branchId) {
      where.branchId = query.branchId;
    }

    if (query.departmentHeadId) {
      where.managerId = query.departmentHeadId;
    }

    if (query.status) {
      const s = query.status.toUpperCase();
      where.status = s;
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { code: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        {
          manager: {
            OR: [
              { firstName: { contains: term, mode: 'insensitive' } },
              { lastName: { contains: term, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const orderBy: Prisma.DepartmentOrderByWithRelationInput = {};
    if (query.sortBy === 'name') {
      orderBy.name = query.sortOrder === 'asc' ? 'asc' : 'desc';
    } else if (query.sortBy === 'monthlyBudget') {
      orderBy.monthlyBudget = query.sortOrder === 'asc' ? 'asc' : 'desc';
    } else {
      orderBy.createdAt = query.sortOrder === 'asc' ? 'asc' : 'desc';
    }

    const [total, items] = await Promise.all([
      this.prisma.department.count({ where }),
      this.prisma.department.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
          manager: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
            },
          },
          _count: {
            select: { employees: true },
          },
        },
      }),
    ]);

    return {
      data: items.map((item) => this.formatDepartmentResponse(item)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string, companyId: string) {
    const cid = await this.getValidCompanyId(companyId);

    const department = await this.prisma.department.findFirst({
      where: { id, companyId: cid, deletedAt: null },
      include: {
        company: { select: { id: true, name: true, email: true, phone: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true, address: true } },
        manager: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        employees: {
          where: { isActive: true },
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            isActive: true,
            designation: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        _count: {
          select: { employees: true },
        },
      },
    });

    if (!department) {
      throw new NotFoundException(`Department with ID "${id}" not found`);
    }

    return {
      ...this.formatDepartmentResponse(department),
      employees: department.employees.map((emp) => ({
        id: emp.id,
        employeeCode: emp.employeeCode,
        name: `${emp.firstName} ${emp.lastName}`.trim(),
        email: emp.email,
        phone: emp.phone || '',
        designation: emp.designation?.name || 'Staff Member',
        status: emp.isActive ? 'Active' : 'Inactive',
      })),
    };
  }

  async update(id: string, companyId: string, dto: UpdateDepartmentDto) {
    const cid = await this.getValidCompanyId(companyId);

    const existing = await this.prisma.department.findFirst({
      where: { id, companyId: cid, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Department with ID "${id}" not found`);
    }

    // 1. Branch validation
    if (dto.branchId !== undefined && dto.branchId !== null) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, companyId: cid, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException(`Branch does not belong to the selected company`);
      }
    }

    // 2. Department Head validation
    let headId = dto.departmentHeadId;
    if (!headId && dto.departmentHeadName) {
      const emp = await this.prisma.employee.findFirst({
        where: {
          companyId: cid,
          OR: [
            { firstName: { contains: dto.departmentHeadName, mode: 'insensitive' } },
            { lastName: { contains: dto.departmentHeadName, mode: 'insensitive' } },
          ],
        },
      });
      if (emp) headId = emp.id;
    }

    if (headId) {
      const headEmployee = await this.prisma.employee.findFirst({
        where: { id: headId, companyId: cid },
      });
      if (!headEmployee) {
        throw new BadRequestException(`Department head employee does not belong to the selected company`);
      }
    }

    // 3. Duplicate name check if changing name or branch
    const targetName = dto.departmentName?.trim() || existing.name;
    const targetBranch = dto.branchId !== undefined ? dto.branchId : existing.branchId;

    if (dto.departmentName || dto.branchId !== undefined) {
      const duplicate = await this.prisma.department.findFirst({
        where: {
          companyId: cid,
          branchId: targetBranch,
          name: { equals: targetName, mode: 'insensitive' },
          id: { not: id },
          deletedAt: null,
        },
      });

      if (duplicate) {
        throw new ConflictException(
          `Another department with name "${targetName}" already exists for this company/branch`
        );
      }
    }

    const dataToUpdate: Prisma.DepartmentUpdateInput = {};

    if (dto.departmentName) dataToUpdate.name = dto.departmentName.trim();
    if (dto.description !== undefined) dataToUpdate.description = dto.description;
    if (dto.branchId !== undefined) {
      dataToUpdate.branch = dto.branchId ? { connect: { id: dto.branchId } } : { disconnect: true };
    }
    if (headId !== undefined) {
      dataToUpdate.manager = headId ? { connect: { id: headId } } : { disconnect: true };
    }
    if (dto.monthlyBudget !== undefined) {
      dataToUpdate.monthlyBudget = new Prisma.Decimal(dto.monthlyBudget);
    }
    if (dto.status) {
      const normalizedStatus = dto.status.toUpperCase();
      dataToUpdate.status = normalizedStatus;
      dataToUpdate.isActive = normalizedStatus === 'ACTIVE';
    }

    const updated = await this.prisma.department.update({
      where: { id },
      data: dataToUpdate,
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
        manager: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        _count: {
          select: { employees: true },
        },
      },
    });

    return this.formatDepartmentResponse(updated);
  }

  async remove(id: string, companyId: string) {
    const cid = await this.getValidCompanyId(companyId);

    const existing = await this.prisma.department.findFirst({
      where: { id, companyId: cid, deletedAt: null },
      include: {
        _count: {
          select: { employees: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Department with ID "${id}" not found`);
    }

    // Check if active employees are assigned
    const activeStaffCount = await this.prisma.employee.count({
      where: {
        departmentId: id,
        companyId: cid,
        isActive: true,
      },
    });

    if (activeStaffCount > 0) {
      throw new BadRequestException(
        `Cannot delete department "${existing.name}" because it has ${activeStaffCount} active employee(s) assigned. Reassign employees first.`
      );
    }

    // Soft delete
    await this.prisma.department.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
        status: 'INACTIVE',
      },
    });

    return {
      success: true,
      message: `Department "${existing.name}" has been successfully deleted`,
      id,
    };
  }

  private formatDepartmentResponse(dept: any) {
    const budgetNum = dept.monthlyBudget ? Number(dept.monthlyBudget) : 0;
    const formattedBudget = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(budgetNum);

    return {
      id: dept.id,
      departmentCode: dept.code || '',
      code: dept.code || '',
      departmentName: dept.name,
      name: dept.name,
      companyId: dept.companyId,
      company: dept.company?.name || '',
      branchId: dept.branchId || null,
      branch: dept.branch?.branchName || (dept.branch?.location ? `${dept.branch.location} Branch` : 'All Branches'),
      departmentHeadId: dept.managerId || null,
      departmentHead: dept.manager
        ? `${dept.manager.firstName} ${dept.manager.lastName}`.trim()
        : 'Not Assigned',
      head: dept.manager
        ? `${dept.manager.firstName} ${dept.manager.lastName}`.trim()
        : 'Not Assigned',
      headEmail: dept.manager?.email || '',
      headPhone: dept.manager?.phone || '',
      description: dept.description || '',
      monthlyBudget: budgetNum,
      numericBudget: budgetNum,
      budgetFormatted: formattedBudget,
      status: (dept.status || (dept.isActive ? 'ACTIVE' : 'INACTIVE')).toUpperCase(),
      isActive: dept.isActive,
      totalStaff: dept._count?.employees || 0,
      staffCount: dept._count?.employees || 0,
      createdAt: dept.createdAt,
      updatedAt: dept.updatedAt,
      createdDate: dept.createdAt ? dept.createdAt.toISOString().split('T')[0] : '',
    };
  }
}
