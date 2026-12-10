<<<<<<< HEAD
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';
=======
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445

@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

<<<<<<< HEAD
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

  async getSummary(companyId: string) {
    const cid = await this.getValidCompanyId(companyId);

    const totalBranches = await this.prisma.branch.count({
      where: { companyId: cid, deletedAt: null },
    });

    const activeBranches = await this.prisma.branch.count({
      where: { companyId: cid, status: 'Active', deletedAt: null },
    });

    const inactiveBranches = await this.prisma.branch.count({
      where: { companyId: cid, status: 'Inactive', deletedAt: null },
    });

    const headOfficeBranch = await this.prisma.branch.findFirst({
      where: { companyId: cid, branchType: 'HEAD_OFFICE', deletedAt: null },
    });

    return {
      totalBranches,
      activeBranches,
      inactiveBranches,
      headOffice: headOfficeBranch ? headOfficeBranch.location.split(',')[0].trim() : 'Chennai',
    };
  }

  async findAll(companyId: string, query: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    location?: string;
  }) {
    const cid = await this.getValidCompanyId(companyId);
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 50;
    const skip = (page - 1) * limit;

    const where: any = {
      companyId: cid,
      deletedAt: null,
    };

    if (query.status && query.status !== 'All Status') {
      where.status = query.status;
    }

    if (query.location && query.location !== 'All Locations') {
      where.location = {
        contains: query.location,
        mode: 'insensitive',
      };
    }

    if (query.search) {
      where.OR = [
        { branchName: { contains: query.search, mode: 'insensitive' } },
        { branchCode: { contains: query.search, mode: 'insensitive' } },
        { location: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [totalRecords, branches] = await Promise.all([
      this.prisma.branch.count({ where }),
      this.prisma.branch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { branchCode: 'asc' },
        include: {
          branchManager: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      }),
    ]);

    const formatted = branches.map((b) => ({
      id: b.id,
      code: b.branchCode,
      name: b.branchName,
      branchType: b.branchType,
      location: b.location,
      address: b.address || '',
      phone: b.contactNumber || '',
      email: b.email || '',
      status: b.status,
      createdOn: b.createdAt.toISOString().split('T')[0],
      manager: b.branchManager
        ? `${b.branchManager.firstName} ${b.branchManager.lastName}`.trim()
        : 'Suresh R',
      managerId: b.branchManagerId,
    }));

    return {
      data: formatted,
      meta: {
        currentPage: page,
        limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / limit),
      },
    };
  }

  async findOne(id: string, companyId: string) {
    const cid = await this.getValidCompanyId(companyId);
    const branch = await this.prisma.branch.findFirst({
      where: { id, companyId: cid, deletedAt: null },
      include: {
        company: { select: { id: true, name: true } },
        branchManager: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    if (!branch) {
      throw new NotFoundException(`Branch with ID ${id} not found`);
    }

    return {
      id: branch.id,
      code: branch.branchCode,
      name: branch.branchName,
      company: branch.company.name,
      companyId: branch.companyId,
      branchType: branch.branchType,
      location: branch.location,
      address: branch.address || '',
      phone: branch.contactNumber || '',
      email: branch.email || '',
      status: branch.status,
      createdOn: branch.createdAt.toISOString().split('T')[0],
      manager: branch.branchManager
        ? `${branch.branchManager.firstName} ${branch.branchManager.lastName}`.trim()
        : 'Suresh R',
      managerId: branch.branchManagerId,
    };
  }

  async create(companyId: string, dto: CreateBranchDto) {
    const cid = await this.getValidCompanyId(companyId);
    if (dto.branchName?.trim()) {
      const dupName = await this.prisma.branch.findFirst({
        where: {
          companyId: cid,
          deletedAt: null,
          branchName: { equals: dto.branchName.trim(), mode: 'insensitive' },
        },
      });
      if (dupName) {
        throw new BadRequestException('Already registered this branch');
      }
    }
    let branchCode = dto.branchCode?.trim();

    if (!branchCode) {
      const allBranches = await this.prisma.branch.findMany({
        where: { companyId: cid },
        select: { branchCode: true },
      });
      let nextNum = allBranches.length + 1;
      branchCode = `BR-${String(nextNum).padStart(3, '0')}`;
      while (allBranches.some((b) => b.branchCode.toLowerCase() === branchCode!.toLowerCase())) {
        nextNum++;
        branchCode = `BR-${String(nextNum).padStart(3, '0')}`;
      }
    } else {
      const existing = await this.prisma.branch.findUnique({
        where: {
          companyId_branchCode: {
            companyId: cid,
            branchCode,
          },
        },
      });

      if (existing) {
        const allBranches = await this.prisma.branch.findMany({
          where: { companyId: cid },
          select: { branchCode: true },
        });
        let nextNum = allBranches.length + 1;
        branchCode = `BR-${String(nextNum).padStart(3, '0')}`;
        while (allBranches.some((b) => b.branchCode.toLowerCase() === branchCode!.toLowerCase())) {
          nextNum++;
          branchCode = `BR-${String(nextNum).padStart(3, '0')}`;
        }
      }
    }

    let managerId = dto.branchManagerId;
    const mgrName = dto.branchManagerName || dto.branchManager;
    if (!managerId && mgrName) {
      const emp = await this.prisma.employee.findFirst({
        where: {
          companyId: cid,
          OR: [
            { firstName: { contains: mgrName, mode: 'insensitive' } },
            { lastName: { contains: mgrName, mode: 'insensitive' } },
          ],
        },
      });
      if (emp) managerId = emp.id;
    }

    const branch = await this.prisma.branch.create({
      data: {
        branchCode,
        branchName: dto.branchName,
        companyId: cid,
        branchType: dto.branchType || 'BRANCH',
        location: dto.location,
        address: dto.address,
        contactNumber: dto.contactNumber,
        email: dto.email,
        branchManagerId: managerId,
        status: dto.status || 'Active',
        isActive: dto.status !== 'Inactive',
      },
      include: {
        branchManager: true,
      },
    });

    return branch;
  }

  async update(id: string, companyId: string, dto: UpdateBranchDto) {
    const cid = await this.getValidCompanyId(companyId);
    const existing = await this.prisma.branch.findFirst({
      where: { id, companyId: cid, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Branch with ID ${id} not found`);
    }

    let managerId = dto.branchManagerId;
    const mgrName = dto.branchManagerName || dto.branchManager;
    if (!managerId && mgrName) {
      const emp = await this.prisma.employee.findFirst({
        where: {
          companyId: cid,
          OR: [
            { firstName: { contains: mgrName, mode: 'insensitive' } },
            { lastName: { contains: mgrName, mode: 'insensitive' } },
          ],
        },
      });
      if (emp) managerId = emp.id;
    }

    const updated = await this.prisma.branch.update({
      where: { id },
      data: {
        ...(dto.branchName && { branchName: dto.branchName }),
        ...(dto.branchType && { branchType: dto.branchType }),
        ...(dto.location && { location: dto.location }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.contactNumber !== undefined && { contactNumber: dto.contactNumber }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(managerId !== undefined && { branchManagerId: managerId }),
        ...(dto.status && {
          status: dto.status,
          isActive: dto.status === 'Active',
        }),
      },
      include: {
        branchManager: true,
      },
    });

    return updated;
  }

  async remove(id: string, companyId: string) {
    const cid = await this.getValidCompanyId(companyId);
    const existing = await this.prisma.branch.findFirst({
      where: { id, companyId: cid, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Branch with ID ${id} not found`);
    }

    // Soft delete to protect history
    await this.prisma.branch.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'Inactive',
        isActive: false,
      },
    });

    return { message: 'Branch deactivated successfully' };
=======
  async create(companyId: string, dto: { code: string; name: string; address?: string; phone?: string; email?: string }) {
    const existing = await (this.prisma as any).branch.findUnique({
      where: { companyId_code: { companyId, code: dto.code } },
    });
    if (existing) {
      throw new ConflictException(`Branch code '${dto.code}' already exists in this company`);
    }
    return (this.prisma as any).branch.create({
      data: { companyId, ...dto },
    });
  }

  async getSummary(companyId: string) {
    const all = await (this.prisma as any).branch.findMany({ where: { companyId } });
    const activeBranches = all.filter((b: any) => b.isActive).length;
    return {
      totalBranches: all.length,
      activeBranches,
      inactiveBranches: all.length - activeBranches,
      headOffice: all[0]?.name || 'Head Office',
    };
  }

  async findAll(companyId: string) {
    return (this.prisma as any).branch.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(companyId: string, id: string) {
    const branch = await (this.prisma as any).branch.findFirst({
      where: { id, companyId },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async update(companyId: string, id: string, dto: { name?: string; address?: string; phone?: string; email?: string; isActive?: boolean }) {
    await this.findOne(companyId, id);
    return (this.prisma as any).branch.update({
      where: { id },
      data: dto,
    });
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  }
}
