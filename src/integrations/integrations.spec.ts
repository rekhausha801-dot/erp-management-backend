import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { IntegrationStatus } from '@prisma/client';
import { IntegrationsService } from './integrations.service';
import { decryptSecret, encryptSecret } from './integration-crypto.util';

describe('Integrations Backend', () => {
  const companyId = 'comp-1';
  const otherCompanyId = 'comp-2';
  const userId = 'user-1';

  const makePrismaMock = () => {
    const integrations: any[] = [];
    const history: any[] = [];
    const tests: any[] = [];
    const executions: any[] = [];
    const audits: any[] = [];

    const txClient = {
      integration: {
        create: jest.fn(async ({ data }: any) => {
          const item = { id: `int-${integrations.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
          integrations.push(item);
          return item;
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const idx = integrations.findIndex((i) => i.id === where.id);
          integrations[idx] = { ...integrations[idx], ...data, updatedAt: new Date() };
          return integrations[idx];
        }),
      },
      integrationStatusHistory: {
        create: jest.fn(async ({ data }: any) => {
          const h = { id: `hist-${history.length + 1}`, ...data, createdAt: new Date() };
          history.push(h);
          return h;
        }),
      },
      integrationConnectionTest: {
        create: jest.fn(async ({ data }: any) => {
          const t = { id: `test-${tests.length + 1}`, ...data, createdAt: new Date() };
          tests.push(t);
          return t;
        }),
      },
      integrationExecutionLog: {
        create: jest.fn(async ({ data }: any) => {
          const e = { id: `exec-${executions.length + 1}`, ...data, createdAt: new Date() };
          executions.push(e);
          return e;
        }),
      },
    };

    return {
      _integrations: integrations,
      _history: history,
      _tests: tests,
      _executions: executions,
      _audits: audits,
      $transaction: jest.fn(async (arg: any) => {
        if (typeof arg === 'function') return arg(txClient);
        return Promise.all(arg);
      }),
      integration: {
        findUnique: jest.fn(async ({ where }: any) =>
          integrations.find(
            (i) => i.companyId === where.companyId_code.companyId && i.code === where.companyId_code.code,
          ) || null,
        ),
        findMany: jest.fn(async ({ where, skip = 0, take = 10 }: any) =>
          integrations.filter((i) => !where?.companyId || i.companyId === where.companyId).slice(skip, skip + take),
        ),
        count: jest.fn(async ({ where }: any) =>
          integrations.filter((i) => {
            if (where?.companyId && i.companyId !== where.companyId) return false;
            if (where?.status?.in && !where.status.in.includes(i.status)) return false;
            if (typeof where?.status === 'string' && i.status !== where.status) return false;
            return true;
          }).length,
        ),
        findFirst: jest.fn(async ({ where }: any) =>
          integrations.find((i) => i.id === where.id && i.companyId === where.companyId) || null,
        ),
        update: txClient.integration.update,
        delete: jest.fn(async ({ where }: any) => {
          const idx = integrations.findIndex((i) => i.id === where.id);
          return integrations.splice(idx, 1)[0];
        }),
      },
      integrationStatusHistory: {
        create: txClient.integrationStatusHistory.create,
        findMany: jest.fn(async () => history),
      },
      integrationConnectionTest: {
        create: txClient.integrationConnectionTest.create,
        findMany: jest.fn(async () => tests),
      },
      integrationExecutionLog: {
        create: txClient.integrationExecutionLog.create,
        findFirst: jest.fn(async () => null),
        findMany: jest.fn(async () => executions),
      },
      integrationAuditLog: {
        create: jest.fn(async ({ data }: any) => {
          const a = { id: `aud-${audits.length + 1}`, ...data, createdAt: new Date() };
          audits.push(a);
          return a;
        }),
        findMany: jest.fn(async () => audits),
      },
    } as any;
  };

  it('encrypts/decrypts secrets, enforces CRUD, duplicate code, status transitions, approval, tenant isolation, and missing config handling', async () => {
    const cipher = encryptSecret('super-secret-key');
    expect(cipher).not.toContain('super-secret-key');
    expect(decryptSecret(cipher)).toBe('super-secret-key');

    const prisma = makePrismaMock();
    const service = new IntegrationsService(prisma);

    // Create
    const created = await service.create(companyId, userId, {
      code: 'REC-7890',
      name: 'Payment Gateway',
      category: 'Enterprise Core',
      type: 'REST API',
      apiKey: 'secret-123',
    });
    expect(created.code).toBe('REC-7890');
    expect((created as any).encryptedApiKey).toBeUndefined();
    expect(created.hasApiKey).toBe(true);

    // Duplicate code
    await expect(
      service.create(companyId, userId, {
        code: 'REC-7890',
        name: 'Dup',
        category: 'Enterprise Core',
        type: 'REST API',
      }),
    ).rejects.toThrow(ConflictException);

    // Tenant isolation
    await expect(service.findOne(otherCompanyId, created.id)).rejects.toThrow();

    // Approval role check
    await expect(service.approve(companyId, created.id, userId, 'STAFF')).rejects.toThrow(ForbiddenException);
    const approved = await service.approve(companyId, created.id, userId, 'ADMIN');
    expect(approved.status).toBe(IntegrationStatus.APPROVED);

    // Invalid status transition
    await expect(
      service.updateStatus(companyId, created.id, userId, IntegrationStatus.COMPLETED),
    ).rejects.toThrow(BadRequestException);

    // Missing API URL testConnection
    const testRes = await service.testConnection(companyId, created.id, userId);
    expect(testRes.success).toBe(false);

    // Dashboard summary
    const summary = await service.getDashboardSummary(companyId);
    expect(summary.total).toBe(1);
    expect(summary.active).toBe(1);
  });
});
