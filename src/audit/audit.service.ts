import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: {
    companyId?: string;
    userId?: string;
    action: string;
    module: string;
    recordId?: string;
    ipAddress?: string;
    metadata?: Record<string, any>;
  }) {
    return (this.prisma as any).auditLog.create({
      data: entry,
    });
  }

  async findByCompany(companyId: string) {
    return (this.prisma as any).auditLog.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
