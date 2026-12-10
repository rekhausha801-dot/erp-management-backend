import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDesignationDto } from './dto/create-designation.dto';
import { UpdateDesignationDto } from './dto/update-designation.dto';
import { FilterDesignationDto } from './dto/filter-designation.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class DesignationsService {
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

  private async generateDesignationCode(companyId: string): Promise<string> {
    const designations = await this.prisma.designation.findMany({
      where: { companyId },
      select: { code: true },
    });

    let nextNumber = designations.length + 1;
    let candidate = `DES-${String(nextNumber).padStart(3, '0')}`;

    const existingCodes = new Set(
      designations.map((d) => (d.code || '').toUpperCase()).filter(Boolean)
    );

    while (existingCodes.has(candidate.toUpperCase())) {
      nextNumber++;
      candidate = `DES-${String(nextNumber).padStart(3, '0')}`;
    }

    return candidate;
  }

  async getSummary(companyId: string) {
    const cid = await this.getValidCompanyId(companyId);

    const [totalDesignations, activeDesignations, totalDepartments, assignedEmployees] =
      await Promise.all([
        this.prisma.designation.count({
          where: { companyId: cid, deletedAt: null },
        }),
        this.prisma.designation.count({
          where: { companyId: cid, status: 'ACTIVE', deletedAt: null },
        }),
        this.prisma.department.count({
          where: { companyId: cid, deletedAt: null },
        }),
        this.prisma.employee.count({
          where: {
            companyId: cid,
            designationId: { not: null },
            isActive: true,
          },
        }),
      ]);

    return {
      totalDesignations,
      activeDesignations,
      totalDepartments,
      assignedEmployees,
    };
  }

  async create(companyId: string, dto: CreateDesignationDto) {
    const cid = await this.getValidCompanyId(dto.companyId || companyId);

    // 1. Validate Company
    const company = await this.prisma.company.findUnique({ where: { id: cid } });
    if (!company) {
      throw new NotFoundException(`Company with ID "${cid}" not found`);
    }

    // Resolve branchId if branchName is given
    let branchId = dto.branchId;
    if (!branchId && dto.branchName && dto.branchName !== 'All Branches') {
      const foundBranch = await this.prisma.branch.findFirst({
        where: {
          companyId: cid,
          branchName: { equals: dto.branchName.trim(), mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (foundBranch) {
        branchId = foundBranch.id;
      }
    }

    // 2. Validate Branch (if provided)
    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, companyId: cid, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException('Branch does not belong to the selected company');
      }
      if (branch.status === 'Inactive' || !branch.isActive) {
        throw new BadRequestException('Cannot assign an inactive branch to a new designation');
      }
    }

    // Resolve departmentId if departmentName is given
    let departmentId = dto.departmentId;
    if (!departmentId && dto.departmentName && dto.departmentName !== 'All Departments') {
      const foundDept = await this.prisma.department.findFirst({
        where: {
          companyId: cid,
          name: { equals: dto.departmentName.trim(), mode: 'insensitive' },
          deletedAt: null,
          ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
        },
      });
      if (foundDept) {
        departmentId = foundDept.id;
      }
    }

    // 3. Validate Department (if provided)
    if (departmentId) {
      const department = await this.prisma.department.findFirst({
        where: { id: departmentId, companyId: cid, deletedAt: null },
      });
      if (!department) {
        throw new BadRequestException('Department does not belong to the selected company');
      }
      if (branchId && department.branchId && department.branchId !== branchId) {
        throw new BadRequestException('Department does not belong to the selected branch');
      }
      if (department.status === 'INACTIVE' || !department.isActive) {
        throw new BadRequestException('Cannot assign an inactive department to a new designation');
      }
    }

    // 4. Duplicate Check (Check both active and soft-deleted records)
    const existing = await this.prisma.designation.findFirst({
      where: {
        companyId: cid,
        branchId: branchId || null,
        departmentId: departmentId || null,
        name: { equals: dto.designationName.trim(), mode: 'insensitive' },
      },
    });

    if (existing && !existing.deletedAt) {
      throw new ConflictException(
        `Designation "${dto.designationName}" already exists for this company, branch and department`
      );
    }

    const designationCode = existing ? existing.code : await this.generateDesignationCode(cid);
    const normalizedStatus = (dto.status || 'ACTIVE').toUpperCase();

    // If previously soft-deleted, reactivate and update instead of duplicate insert
    if (existing && existing.deletedAt) {
      const restored = await this.prisma.designation.update({
        where: { id: existing.id },
        data: {
          name: dto.designationName.trim(),
          level: dto.level || 'Mid-Level',
          description: dto.description || null,
          status: normalizedStatus,
          isActive: normalizedStatus === 'ACTIVE',
          deletedAt: null,
        },
        include: {
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
          department: { select: { id: true, code: true, name: true } },
          _count: {
            select: { employees: true },
          },
        },
      });
      return this.formatDesignationResponse(restored);
    }

    const created = await this.prisma.designation.create({
      data: {
        code: designationCode,
        name: dto.designationName.trim(),
        companyId: cid,
        branchId: branchId || null,
        departmentId: departmentId || null,
        level: dto.level || 'Mid-Level',
        description: dto.description || null,
        status: normalizedStatus,
        isActive: normalizedStatus === 'ACTIVE',
      },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: {
          select: { employees: true },
        },
      },
    });

    return this.formatDesignationResponse(created);
  }

  async findAll(companyId: string, query: FilterDesignationDto) {
    const cid = await this.getValidCompanyId(query.companyId || companyId);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.DesignationWhereInput = {
      companyId: cid,
      deletedAt: null,
    };

    if (query.branchId) {
      where.branchId = query.branchId;
    }

    if (query.departmentId) {
      where.departmentId = query.departmentId;
    }

    if (query.level) {
      where.level = query.level;
    }

    if (query.status) {
      where.status = query.status.toUpperCase();
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { code: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { department: { name: { contains: term, mode: 'insensitive' } } },
        { branch: { branchName: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const orderBy: Prisma.DesignationOrderByWithRelationInput = {};
    if (query.sortBy === 'name') {
      orderBy.name = query.sortOrder === 'asc' ? 'asc' : 'desc';
    } else if (query.sortBy === 'level') {
      orderBy.level = query.sortOrder === 'asc' ? 'asc' : 'desc';
    } else {
      orderBy.createdAt = query.sortOrder === 'asc' ? 'asc' : 'desc';
    }

    const [total, items] = await Promise.all([
      this.prisma.designation.count({ where }),
      this.prisma.designation.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
          department: { select: { id: true, code: true, name: true } },
          _count: {
            select: { employees: true },
          },
        },
      }),
    ]);

    return {
      data: items.map((item) => this.formatDesignationResponse(item)),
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

    const designation = await this.prisma.designation.findFirst({
      where: { id, companyId: cid, deletedAt: null },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true, address: true } },
        department: { select: { id: true, code: true, name: true, description: true } },
        employees: {
          where: { isActive: true },
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            joiningDate: true,
            isActive: true,
          },
        },
        _count: {
          select: { employees: true },
        },
      },
    });

    if (!designation) {
      throw new NotFoundException(`Designation with ID "${id}" not found`);
    }

    return {
      ...this.formatDesignationResponse(designation),
      employees: designation.employees.map((emp) => ({
        id: emp.id,
        employeeCode: emp.employeeCode,
        name: `${emp.firstName} ${emp.lastName}`.trim(),
        email: emp.email,
        phone: emp.phone || '',
        joiningDate: emp.joiningDate ? emp.joiningDate.toISOString().split('T')[0] : '',
        status: emp.isActive ? 'Active' : 'Inactive',
      })),
    };
  }

  async update(id: string, companyId: string, dto: UpdateDesignationDto) {
    const cid = await this.getValidCompanyId(companyId);

    const existing = await this.prisma.designation.findFirst({
      where: { id, companyId: cid, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Designation with ID "${id}" not found`);
    }

    // Resolve branchId if branchName is given
    let branchId = dto.branchId;
    if (branchId === undefined && dto.branchName && dto.branchName !== 'All Branches') {
      const foundBranch = await this.prisma.branch.findFirst({
        where: {
          companyId: cid,
          branchName: { equals: dto.branchName.trim(), mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (foundBranch) {
        branchId = foundBranch.id;
      }
    }

    // Validate Branch
    if (branchId !== undefined && branchId !== null) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, companyId: cid, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException('Branch does not belong to selected company');
      }
    }

    // Resolve departmentId if departmentName is given
    let departmentId = dto.departmentId;
    if (departmentId === undefined && dto.departmentName && dto.departmentName !== 'All Departments') {
      const targetBId = branchId !== undefined ? branchId : existing.branchId;
      const foundDept = await this.prisma.department.findFirst({
        where: {
          companyId: cid,
          name: { equals: dto.departmentName.trim(), mode: 'insensitive' },
          deletedAt: null,
          ...(targetBId ? { OR: [{ branchId: targetBId }, { branchId: null }] } : {}),
        },
      });
      if (foundDept) {
        departmentId = foundDept.id;
      }
    }

    // Validate Department
    if (departmentId !== undefined && departmentId !== null) {
      const department = await this.prisma.department.findFirst({
        where: { id: departmentId, companyId: cid, deletedAt: null },
      });
      if (!department) {
        throw new BadRequestException('Department does not belong to selected company');
      }
    }

    // Duplicate check
    const targetName = dto.designationName?.trim() || existing.name;
    const targetBranch = branchId !== undefined ? branchId : existing.branchId;
    const targetDept = departmentId !== undefined ? departmentId : existing.departmentId;

    if (dto.designationName || branchId !== undefined || departmentId !== undefined) {
      const duplicate = await this.prisma.designation.findFirst({
        where: {
          companyId: cid,
          branchId: targetBranch,
          departmentId: targetDept,
          name: { equals: targetName, mode: 'insensitive' },
          id: { not: id },
          deletedAt: null,
        },
      });

      if (duplicate) {
        throw new ConflictException(
          `Designation "${targetName}" already exists for this branch and department`
        );
      }
    }

    const dataToUpdate: Prisma.DesignationUpdateInput = {};
    if (dto.designationName) dataToUpdate.name = dto.designationName.trim();
    if (dto.level) dataToUpdate.level = dto.level;
    if (dto.description !== undefined) dataToUpdate.description = dto.description;
    if (branchId !== undefined) {
      dataToUpdate.branch = branchId ? { connect: { id: branchId } } : { disconnect: true };
    }
    if (departmentId !== undefined) {
      dataToUpdate.department = departmentId ? { connect: { id: departmentId } } : { disconnect: true };
    }
    if (dto.status) {
      const normalizedStatus = dto.status.toUpperCase();
      dataToUpdate.status = normalizedStatus;
      dataToUpdate.isActive = normalizedStatus === 'ACTIVE';
    }

    const updated = await this.prisma.designation.update({
      where: { id },
      data: dataToUpdate,
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: {
          select: { employees: true },
        },
      },
    });

    return this.formatDesignationResponse(updated);
  }

  async updateStatus(id: string, companyId: string, status: string) {
    const cid = await this.getValidCompanyId(companyId);

    const existing = await this.prisma.designation.findFirst({
      where: { id, companyId: cid, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Designation with ID "${id}" not found`);
    }

    const normalizedStatus = status.toUpperCase();

    const updated = await this.prisma.designation.update({
      where: { id },
      data: {
        status: normalizedStatus,
        isActive: normalizedStatus === 'ACTIVE',
      },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, branchCode: true, branchName: true, location: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: {
          select: { employees: true },
        },
      },
    });

    return this.formatDesignationResponse(updated);
  }

  async remove(id: string, companyId: string) {
    const cid = await this.getValidCompanyId(companyId);

    const existing = await this.prisma.designation.findFirst({
      where: { id, companyId: cid, deletedAt: null },
      include: {
        _count: {
          select: { employees: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Designation with ID "${id}" not found`);
    }

    const activeStaffCount = await this.prisma.employee.count({
      where: {
        designationId: id,
        companyId: cid,
        isActive: true,
      },
    });

    if (activeStaffCount > 0) {
      throw new BadRequestException(
        `Cannot delete designation "${existing.name}" because it currently has ${activeStaffCount} active employee(s) assigned. Reassign employees or deactivate this designation.`
      );
    }

    // Soft delete
    await this.prisma.designation.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'INACTIVE',
        isActive: false,
      },
    });

    return {
      success: true,
      message: `Designation "${existing.name}" has been successfully deleted`,
      id,
    };
  }

  private formatDesignationResponse(item: any) {
    return {
      id: item.id,
      designationCode: item.code || '',
      code: item.code || '',
      designationName: item.name,
      name: item.name,
      companyId: item.companyId,
      companyName: item.company?.name || 'Sri Thillai Traders',
      branchId: item.branchId || null,
      branchName: item.branch?.branchName || (item.branch?.location ? `${item.branch.location} Branch` : 'All Branches'),
      departmentId: item.departmentId || null,
      departmentName: item.department?.name || 'General Operations',
      level: item.level || 'Mid-Level',
      description: item.description || '',
      status: (item.status || (item.isActive ? 'ACTIVE' : 'INACTIVE')).toUpperCase(),
      isActive: item.isActive,
      totalEmployees: item._count?.employees || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      createdDate: item.createdAt ? item.createdAt.toISOString().split('T')[0] : '',
    };
  }
}
