import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IntegrationStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateIntegrationDto,
  ExecuteIntegrationDto,
  QueryIntegrationDto,
  UpdateIntegrationDto,
} from './dto/integration.dto';
import { decryptSecret, encryptSecret } from './integration-crypto.util';
import { VALID_STATUS_TRANSITIONS } from './integrations.constants';

const APPROVER_ROLES = new Set(['SUPER_ADMIN', 'SUPERADMIN', 'ADMIN', 'COMPANY_ADMIN']);

@Injectable()
export class IntegrationsService {
  constructor(private readonly prisma: PrismaService) {}

  private sanitizeIntegration(item: any) {
    if (!item) return item;
    const {
      encryptedApiKey,
      encryptedClientSecret,
      encryptedAccessToken,
      ...rest
    } = item;
    return {
      ...rest,
      hasApiKey: Boolean(encryptedApiKey),
      hasClientSecret: Boolean(encryptedClientSecret),
      hasAccessToken: Boolean(encryptedAccessToken),
    };
  }

  private async logAudit(params: {
    companyId: string;
    integrationId?: string;
    userId: string;
    action: string;
    previousStatus?: string;
    newStatus?: string;
    details?: string;
  }) {
    await this.prisma.integrationAuditLog.create({
      data: {
        companyId: params.companyId,
        integrationId: params.integrationId || null,
        userId: params.userId,
        action: params.action,
        previousStatus: params.previousStatus || null,
        newStatus: params.newStatus || null,
        details: params.details || null,
      },
    });
  }

  async create(companyId: string, userId: string, dto: CreateIntegrationDto) {
    const existing = await this.prisma.integration.findUnique({
      where: { companyId_code: { companyId, code: dto.code.trim() } },
    });
    if (existing) {
      throw new ConflictException(`Integration code "${dto.code}" already exists.`);
    }

    const initialStatus = dto.status ?? IntegrationStatus.PENDING_REVIEW;

    const created = await this.prisma.$transaction(async (tx) => {
      const record = await tx.integration.create({
        data: {
          companyId,
          code: dto.code.trim(),
          name: dto.name.trim(),
          category: dto.category,
          type: dto.type,
          description: dto.description?.trim() || null,
          providerName: dto.providerName?.trim() || null,
          apiUrl: dto.apiUrl?.trim() || null,
          authType: dto.authType || 'NONE',
          encryptedApiKey: encryptSecret(dto.apiKey),
          clientId: dto.clientId?.trim() || null,
          encryptedClientSecret: encryptSecret(dto.clientSecret),
          encryptedAccessToken: encryptSecret(dto.accessToken),
          webhookUrl: dto.webhookUrl?.trim() || null,
          connectionSettings: dto.connectionSettings || undefined,
          status: initialStatus,
          createdBy: userId,
          updatedBy: userId,
        },
      });

      await tx.integrationStatusHistory.create({
        data: {
          integrationId: record.id,
          companyId,
          previousStatus: null,
          newStatus: initialStatus,
          changedBy: userId,
          reason: 'Initial creation',
        },
      });

      return record;
    });

    await this.logAudit({
      companyId,
      integrationId: created.id,
      userId,
      action: 'INTEGRATION_CREATED',
      newStatus: created.status,
      details: created.code,
    });

    return this.sanitizeIntegration(created);
  }

  private buildWhere(
    companyId: string,
    query: QueryIntegrationDto,
  ): Prisma.IntegrationWhereInput {
    const where: Prisma.IntegrationWhereInput = { companyId };
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { code: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
        { providerName: { contains: s, mode: 'insensitive' } },
      ];
    }
    if (query.category) where.category = query.category;
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.updatedBy) where.updatedBy = query.updatedBy;
    if (query.createdFrom || query.createdTo) {
      where.createdAt = {
        ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}),
        ...(query.createdTo ? { lte: new Date(query.createdTo) } : {}),
      };
    }
    return where;
  }

  async findAll(companyId: string, query: QueryIntegrationDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const where = this.buildWhere(companyId, query);

    const allowedSort = new Set(['code', 'name', 'category', 'type', 'status', 'createdAt', 'updatedAt']);
    const sortBy = allowedSort.has(query.sortBy || '') ? query.sortBy! : 'updatedAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.prisma.integration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.integration.count({ where }),
    ]);

    return {
      items: items.map((i) => this.sanitizeIntegration(i)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(companyId: string, id: string) {
    const item = await this.prisma.integration.findFirst({
      where: { id, companyId },
      include: {
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 20 },
        connectionTests: { orderBy: { createdAt: 'desc' }, take: 10 },
        executionLogs: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });
    if (!item) {
      throw new NotFoundException('Integration not found.');
    }
    return this.sanitizeIntegration(item);
  }

  async update(companyId: string, id: string, userId: string, dto: UpdateIntegrationDto) {
    const existing = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Integration not found.');

    if (dto.code && dto.code.trim() !== existing.code) {
      const dup = await this.prisma.integration.findUnique({
        where: { companyId_code: { companyId, code: dto.code.trim() } },
      });
      if (dup) throw new ConflictException(`Integration code "${dto.code}" already exists.`);
    }

    const updated = await this.prisma.integration.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.providerName !== undefined ? { providerName: dto.providerName } : {}),
        ...(dto.apiUrl !== undefined ? { apiUrl: dto.apiUrl } : {}),
        ...(dto.authType !== undefined ? { authType: dto.authType } : {}),
        ...(dto.apiKey !== undefined ? { encryptedApiKey: encryptSecret(dto.apiKey) } : {}),
        ...(dto.clientId !== undefined ? { clientId: dto.clientId } : {}),
        ...(dto.clientSecret !== undefined ? { encryptedClientSecret: encryptSecret(dto.clientSecret) } : {}),
        ...(dto.accessToken !== undefined ? { encryptedAccessToken: encryptSecret(dto.accessToken) } : {}),
        ...(dto.webhookUrl !== undefined ? { webhookUrl: dto.webhookUrl } : {}),
        ...(dto.connectionSettings !== undefined ? { connectionSettings: dto.connectionSettings } : {}),
        updatedBy: userId,
      },
    });

    await this.logAudit({
      companyId,
      integrationId: id,
      userId,
      action: 'INTEGRATION_UPDATED',
      previousStatus: existing.status,
      newStatus: updated.status,
      details: updated.code,
    });

    return this.sanitizeIntegration(updated);
  }

  async updateStatus(
    companyId: string,
    id: string,
    userId: string,
    newStatus: IntegrationStatus,
    reason?: string,
  ) {
    const existing = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Integration not found.');

    const allowed = VALID_STATUS_TRANSITIONS[existing.status] || [];
    if (existing.status !== newStatus && !allowed.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${existing.status} to ${newStatus}.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const rec = await tx.integration.update({
        where: { id },
        data: { status: newStatus, updatedBy: userId },
      });
      await tx.integrationStatusHistory.create({
        data: {
          integrationId: id,
          companyId,
          previousStatus: existing.status,
          newStatus,
          changedBy: userId,
          reason: reason || null,
        },
      });
      return rec;
    });

    await this.logAudit({
      companyId,
      integrationId: id,
      userId,
      action:
        newStatus === IntegrationStatus.ACTIVE
          ? 'INTEGRATION_ACTIVATED'
          : newStatus === IntegrationStatus.INACTIVE
          ? 'INTEGRATION_DEACTIVATED'
          : newStatus === IntegrationStatus.ARCHIVED
          ? 'INTEGRATION_ARCHIVED'
          : `INTEGRATION_STATUS_${newStatus}`,
      previousStatus: existing.status,
      newStatus,
      details: reason,
    });

    return this.sanitizeIntegration(updated);
  }

  async approve(companyId: string, id: string, userId: string, userRole: string) {
    if (!APPROVER_ROLES.has((userRole || '').toUpperCase())) {
      throw new ForbiddenException('You are not authorized to approve integrations.');
    }
    const existing = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Integration not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const rec = await tx.integration.update({
        where: { id },
        data: {
          status: IntegrationStatus.APPROVED,
          approvedBy: userId,
          approvedAt: new Date(),
          rejectedBy: null,
          rejectedAt: null,
          rejectionReason: null,
          updatedBy: userId,
        },
      });
      await tx.integrationStatusHistory.create({
        data: {
          integrationId: id,
          companyId,
          previousStatus: existing.status,
          newStatus: IntegrationStatus.APPROVED,
          changedBy: userId,
          reason: 'Approved',
        },
      });
      return rec;
    });

    await this.logAudit({
      companyId,
      integrationId: id,
      userId,
      action: 'INTEGRATION_APPROVED',
      previousStatus: existing.status,
      newStatus: IntegrationStatus.APPROVED,
    });

    return this.sanitizeIntegration(updated);
  }

  async reject(companyId: string, id: string, userId: string, userRole: string, reason: string) {
    if (!APPROVER_ROLES.has((userRole || '').toUpperCase())) {
      throw new ForbiddenException('You are not authorized to reject integrations.');
    }
    const existing = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Integration not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const rec = await tx.integration.update({
        where: { id },
        data: {
          status: IntegrationStatus.INACTIVE,
          rejectedBy: userId,
          rejectedAt: new Date(),
          rejectionReason: reason,
          updatedBy: userId,
        },
      });
      await tx.integrationStatusHistory.create({
        data: {
          integrationId: id,
          companyId,
          previousStatus: existing.status,
          newStatus: IntegrationStatus.INACTIVE,
          changedBy: userId,
          reason,
        },
      });
      return rec;
    });

    await this.logAudit({
      companyId,
      integrationId: id,
      userId,
      action: 'INTEGRATION_REJECTED',
      previousStatus: existing.status,
      newStatus: IntegrationStatus.INACTIVE,
      details: reason,
    });

    return this.sanitizeIntegration(updated);
  }

  async remove(companyId: string, id: string, userId: string) {
    const existing = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Integration not found.');

    await this.logAudit({
      companyId,
      integrationId: id,
      userId,
      action: 'INTEGRATION_DELETED',
      previousStatus: existing.status,
      details: existing.code,
    });

    await this.prisma.integration.delete({ where: { id } });
    return { deleted: true, id };
  }

  async testConnection(companyId: string, id: string, userId: string) {
    const integration = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!integration) throw new NotFoundException('Integration not found.');

    if (!integration.apiUrl) {
      const errMsg = 'API URL is not configured for this integration.';
      await this.prisma.integrationConnectionTest.create({
        data: {
          integrationId: id,
          companyId,
          testedBy: userId,
          success: false,
          errorMessage: errMsg,
        },
      });
      return { success: false, errorMessage: errMsg };
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    const apiKey = decryptSecret(integration.encryptedApiKey);
    const accessToken = decryptSecret(integration.encryptedAccessToken);
    if (apiKey) headers['x-api-key'] = apiKey;
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(integration.apiUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const success = response.ok;

      await this.prisma.$transaction([
        this.prisma.integrationConnectionTest.create({
          data: {
            integrationId: id,
            companyId,
            testedBy: userId,
            success,
            httpStatus: response.status,
            durationMs,
            errorMessage: success ? null : `HTTP ${response.status} ${response.statusText}`,
          },
        }),
        this.prisma.integration.update({
          where: { id },
          data: {
            lastTestStatus: success ? 'SUCCESS' : 'FAILED',
            lastTestedAt: new Date(),
          },
        }),
      ]);

      await this.logAudit({
        companyId,
        integrationId: id,
        userId,
        action: 'CONNECTION_TESTED',
        details: `status=${response.status} success=${success}`,
      });

      return { success, httpStatus: response.status, durationMs };
    } catch (err: any) {
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const errorMessage = err?.name === 'AbortError' ? 'Connection timed out' : err?.message || 'Connection failed';

      await this.prisma.$transaction([
        this.prisma.integrationConnectionTest.create({
          data: {
            integrationId: id,
            companyId,
            testedBy: userId,
            success: false,
            durationMs,
            errorMessage,
          },
        }),
        this.prisma.integration.update({
          where: { id },
          data: { lastTestStatus: 'FAILED', lastTestedAt: new Date() },
        }),
      ]);

      return { success: false, durationMs, errorMessage };
    }
  }

  async execute(companyId: string, id: string, userId: string, dto: ExecuteIntegrationDto) {
    const integration = await this.prisma.integration.findFirst({ where: { id, companyId } });
    if (!integration) throw new NotFoundException('Integration not found.');

    if (!integration.apiUrl) {
      throw new BadRequestException('Cannot execute integration: API URL is not configured.');
    }

    if (dto.idempotencyKey) {
      const existingExec = await this.prisma.integrationExecutionLog.findFirst({
        where: { integrationId: id, companyId, idempotencyKey: dto.idempotencyKey },
      });
      if (existingExec) {
        return existingExec;
      }
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const apiKey = decryptSecret(integration.encryptedApiKey);
    const accessToken = decryptSecret(integration.encryptedAccessToken);
    if (apiKey) headers['x-api-key'] = apiKey;
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(integration.apiUrl, {
        method: dto.payload ? 'POST' : 'GET',
        headers,
        body: dto.payload ? JSON.stringify(dto.payload) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const success = response.ok;
      const newStatus = success ? IntegrationStatus.COMPLETED : IntegrationStatus.FAILED;

      const execLog = await this.prisma.$transaction(async (tx) => {
        const log = await tx.integrationExecutionLog.create({
          data: {
            integrationId: id,
            companyId,
            executedBy: userId,
            status: success ? 'SUCCESS' : 'FAILED',
            httpStatus: response.status,
            durationMs,
            idempotencyKey: dto.idempotencyKey || null,
            responseSummary: `HTTP ${response.status}`,
            errorMessage: success ? null : `HTTP ${response.status} ${response.statusText}`,
          },
        });
        await tx.integration.update({
          where: { id },
          data: {
            status: newStatus,
            lastExecutionStatus: success ? 'SUCCESS' : 'FAILED',
            lastExecutedAt: new Date(),
            updatedBy: userId,
          },
        });
        return log;
      });

      await this.logAudit({
        companyId,
        integrationId: id,
        userId,
        action: success ? 'INTEGRATION_EXECUTED' : 'INTEGRATION_FAILED',
        previousStatus: integration.status,
        newStatus,
        details: `HTTP ${response.status}`,
      });

      return execLog;
    } catch (err: any) {
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const errorMessage = err?.name === 'AbortError' ? 'Execution timed out' : err?.message || 'Execution failed';

      const execLog = await this.prisma.$transaction(async (tx) => {
        const log = await tx.integrationExecutionLog.create({
          data: {
            integrationId: id,
            companyId,
            executedBy: userId,
            status: 'FAILED',
            durationMs,
            idempotencyKey: dto.idempotencyKey || null,
            errorMessage,
          },
        });
        await tx.integration.update({
          where: { id },
          data: {
            status: IntegrationStatus.FAILED,
            lastExecutionStatus: 'FAILED',
            lastExecutedAt: new Date(),
            updatedBy: userId,
          },
        });
        return log;
      });

      await this.logAudit({
        companyId,
        integrationId: id,
        userId,
        action: 'INTEGRATION_FAILED',
        previousStatus: integration.status,
        newStatus: IntegrationStatus.FAILED,
        details: errorMessage,
      });

      return execLog;
    }
  }

  async getDashboardSummary(companyId: string) {
    const [total, active, pendingReview, processing, completed, failed, archived] =
      await Promise.all([
        this.prisma.integration.count({ where: { companyId } }),
        this.prisma.integration.count({
          where: { companyId, status: { in: [IntegrationStatus.ACTIVE, IntegrationStatus.APPROVED] } },
        }),
        this.prisma.integration.count({ where: { companyId, status: IntegrationStatus.PENDING_REVIEW } }),
        this.prisma.integration.count({ where: { companyId, status: IntegrationStatus.PROCESSING } }),
        this.prisma.integration.count({ where: { companyId, status: IntegrationStatus.COMPLETED } }),
        this.prisma.integration.count({ where: { companyId, status: IntegrationStatus.FAILED } }),
        this.prisma.integration.count({ where: { companyId, status: IntegrationStatus.ARCHIVED } }),
      ]);

    return {
      total,
      active,
      pendingReview,
      processing,
      completed,
      failed,
      archived,
    };
  }

  async getHistory(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.integrationStatusHistory.findMany({
      where: { integrationId: id, companyId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getLogs(companyId: string, id: string) {
    await this.findOne(companyId, id);
    const [executions, tests, audits] = await Promise.all([
      this.prisma.integrationExecutionLog.findMany({
        where: { integrationId: id, companyId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.integrationConnectionTest.findMany({
        where: { integrationId: id, companyId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.integrationAuditLog.findMany({
        where: { integrationId: id, companyId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { executions, tests, audits };
  }

  async exportCsv(companyId: string, query: QueryIntegrationDto): Promise<Buffer> {
    const where = this.buildWhere(companyId, query);
    const rows = await this.prisma.integration.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    const header = [
      'Integration Code',
      'Integration Name',
      'Category',
      'Type',
      'Provider',
      'Status',
      'Updated By',
      'Updated Date',
    ].join(',');
    const esc = (v: any) => `"${String(v || '').replace(/"/g, '""')}"`;
    const lines = rows.map((r) =>
      [
        esc(r.code),
        esc(r.name),
        esc(r.category),
        esc(r.type),
        esc(r.providerName),
        esc(r.status),
        esc(r.updatedBy),
        esc(r.updatedAt.toISOString().split('T')[0]),
      ].join(','),
    );
    return Buffer.from([header, ...lines].join('\r\n'), 'utf-8');
  }
}
