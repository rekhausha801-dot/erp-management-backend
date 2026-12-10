import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditLogStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryAuditLogDto } from './dto/audit-log.dto';

const SENSITIVE_KEYS = new Set([
  'password',
  'newPassword',
  'oldPassword',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'clientSecret',
  'apiKey',
  'encryptedApiKey',
  'encryptedClientSecret',
  'encryptedAccessToken',
]);

export interface RecordAuditLogParams {
  companyId: string;
  userId?: string;
  userName?: string;
  module: string;
  action: string;
  description: string;
  entityType?: string;
  entityId?: string;
  previousValues?: any;
  newValues?: any;
  ipAddress?: string;
  userAgent?: string;
  requestMethod?: string;
  requestUrl?: string;
  status?: AuditLogStatus;
  errorMessage?: string;
}

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(private readonly prisma: PrismaService) {}

  maskSensitive(value: any): any {
    if (value === null || value === undefined) return value;
    if (Array.isArray(value)) return value.map((v) => this.maskSensitive(v));
    if (typeof value === 'object') {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        if (SENSITIVE_KEYS.has(k)) {
          out[k] = '***MASKED***';
        } else {
          out[k] = this.maskSensitive(v);
        }
      }
      return out;
    }
    return value;
  }

  async record(params: RecordAuditLogParams): Promise<void> {
    try {
      const logId = `LOG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      await this.prisma.auditLog.create({
        data: {
          logId,
          companyId: params.companyId,
          userId: params.userId || null,
          userName: params.userName || null,
          module: params.module,
          action: params.action,
          description: params.description,
          entityType: params.entityType || null,
          entityId: params.entityId || null,
          previousValues: params.previousValues ? this.maskSensitive(params.previousValues) : undefined,
          newValues: params.newValues ? this.maskSensitive(params.newValues) : undefined,
          ipAddress: params.ipAddress || null,
          userAgent: params.userAgent || null,
          requestMethod: params.requestMethod || null,
          requestUrl: params.requestUrl || null,
          status: params.status ?? AuditLogStatus.SUCCESS,
          errorMessage: params.errorMessage || null,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to write audit log: ${err?.message}`);
    }
  }

  private buildWhere(companyId: string, query: QueryAuditLogDto): Prisma.AuditLogWhereInput {
    const where: Prisma.AuditLogWhereInput = { companyId };
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { logId: { contains: s, mode: 'insensitive' } },
        { userName: { contains: s, mode: 'insensitive' } },
        { module: { contains: s, mode: 'insensitive' } },
        { action: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
      ];
    }
    if (query.userId) where.userId = query.userId;
    if (query.module) where.module = query.module;
    if (query.action) where.action = query.action;
    if (query.status) where.status = query.status;
    if (query.ipAddress) where.ipAddress = { contains: query.ipAddress };
    if (query.createdFrom || query.createdTo) {
      where.createdAt = {
        ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}),
        ...(query.createdTo ? { lte: new Date(query.createdTo) } : {}),
      };
    }
    return where;
  }

  async getDashboardSummary(companyId: string, query: QueryAuditLogDto) {
    const baseWhere = this.buildWhere(companyId, query);
    const [
      totalLogs,
      successfulActions,
      failedActions,
      createOperations,
      updateOperations,
      deleteOperations,
      loginActivities,
      securityEvents,
    ] = await Promise.all([
      this.prisma.auditLog.count({ where: baseWhere }),
      this.prisma.auditLog.count({ where: { ...baseWhere, status: AuditLogStatus.SUCCESS } }),
      this.prisma.auditLog.count({
        where: { ...baseWhere, status: { in: [AuditLogStatus.FAILED, AuditLogStatus.BLOCKED] } },
      }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'CREATE' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'UPDATE' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'DELETE' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: { in: ['LOGIN', 'LOGOUT', 'FAILED_LOGIN'] } } }),
      this.prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: { in: ['FAILED_LOGIN', 'ACCESS_DENIED', 'PERMISSION_CHANGE', 'PASSWORD_CHANGE'] },
        },
      }),
    ]);

    return {
      totalLogs,
      successfulActions,
      failedActions,
      createOperations,
      updateOperations,
      deleteOperations,
      loginActivities,
      securityEvents,
    };
  }

  async findAll(companyId: string, query: QueryAuditLogDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const where = this.buildWhere(companyId, query);

    const allowedSort = new Set(['logId', 'module', 'action', 'status', 'createdAt']);
    const sortBy = allowedSort.has(query.sortBy || '') ? query.sortBy! : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(companyId: string, id: string) {
    const item = await this.prisma.auditLog.findFirst({ where: { id, companyId } });
    if (!item) throw new NotFoundException('Audit log not found.');
    return item;
  }

  async getEntityHistory(companyId: string, id: string) {
    const item = await this.findOne(companyId, id);
    if (!item.entityId) return [item];
    return this.prisma.auditLog.findMany({
      where: { companyId, entityId: item.entityId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async exportLogs(
    companyId: string,
    userId: string,
    query: QueryAuditLogDto,
    format: 'CSV' | 'PDF' = 'CSV',
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    const where = this.buildWhere(companyId, query);
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    await this.record({
      companyId,
      userId,
      module: 'Audit Logs',
      action: 'EXPORT',
      description: `Exported ${rows.length} audit logs (${format})`,
      status: AuditLogStatus.SUCCESS,
    });

    if (format === 'PDF') {
      const lines = [
        'Audit Logs Report',
        `Total Records: ${rows.length}`,
        ...rows.slice(0, 40).map((r) => `${r.logId} | ${r.module} | ${r.action} | ${r.status} | ${r.createdAt.toISOString()}`),
      ];
      const stream = ['BT', '/F1 10 Tf', '40 760 Td', '14 TL', ...lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`), 'ET'].join('\n');
      const pdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000500 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n570\n%%EOF`;
      return { buffer: Buffer.from(pdf, 'utf-8'), contentType: 'application/pdf', fileName: 'audit-logs.pdf' };
    }

    const header = ['Log ID', 'User', 'Module', 'Action', 'Description', 'Status', 'IP Address', 'Date Time'].join(',');
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvLines = rows.map((r) =>
      [esc(r.logId), esc(r.userName || r.userId), esc(r.module), esc(r.action), esc(r.description), esc(r.status), esc(r.ipAddress), esc(r.createdAt.toISOString())].join(','),
    );
    return {
      buffer: Buffer.from([header, ...csvLines].join('\r\n'), 'utf-8'),
      contentType: 'text/csv; charset=utf-8',
      fileName: 'audit-logs.csv',
    };
  }
}
