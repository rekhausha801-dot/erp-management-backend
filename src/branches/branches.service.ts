import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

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
  }
}
