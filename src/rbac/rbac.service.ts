import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RbacService {
  constructor(private readonly prisma: PrismaService) {}

  async getMatrix(companyId: string) {
    return this.prisma.rbacPermissionMatrix.findMany({
      where: { companyId },
      orderBy: { moduleName: 'asc' },
    });
  }

  async saveMatrix(
    companyId: string,
    items: Array<{ moduleKey: string; moduleName: string; scope?: string; role: string; permissions: string[] }>,
  ) {
    return this.prisma.$transaction(
      items.map((item) =>
        this.prisma.rbacPermissionMatrix.upsert({
          where: {
            companyId_moduleKey_role: {
              companyId,
              moduleKey: item.moduleKey,
              role: item.role,
            },
          },
          update: {
            moduleName: item.moduleName,
            scope: item.scope || 'Common',
            permissions: item.permissions || [],
          },
          create: {
            companyId,
            moduleKey: item.moduleKey,
            moduleName: item.moduleName,
            scope: item.scope || 'Common',
            role: item.role,
            permissions: item.permissions || [],
          },
        }),
      ),
    );
  }

  async resetDefaults(companyId: string) {
    await this.prisma.rbacPermissionMatrix.deleteMany({ where: { companyId } });
    return { reset: true };
  }

  async getDashboardSummary(companyId: string) {
    const rows = await this.prisma.rbacPermissionMatrix.findMany({ where: { companyId } });
    const roles = new Set(rows.map((r) => r.role));
    const modules = new Set(rows.map((r) => r.moduleKey));
    const activeGrants = rows.reduce((sum, r) => sum + r.permissions.length, 0);
    return {
      activeRoles: roles.size || 5,
      totalModules: modules.size || 12,
      activeGrants,
    };
  }
}
