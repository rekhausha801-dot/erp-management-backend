import { AuditLogsService } from './audit-logs.service';

describe('AuditLogsService', () => {
  it('masks sensitive fields, records logs safely, computes dashboard summary, and exports CSV/PDF', async () => {
    const logs: any[] = [];
    const prisma = {
      auditLog: {
        create: jest.fn(async ({ data }: any) => {
          const item = { id: `id-${logs.length + 1}`, ...data, createdAt: new Date() };
          logs.push(item);
          return item;
        }),
        count: jest.fn(async ({ where }: any) =>
          logs.filter((l) => !where?.companyId || l.companyId === where.companyId).length,
        ),
        findMany: jest.fn(async ({ where }: any) =>
          logs.filter((l) => !where?.companyId || l.companyId === where.companyId),
        ),
        findFirst: jest.fn(async ({ where }: any) => logs.find((l) => l.id === where.id) || null),
      },
    } as any;

    const service = new AuditLogsService(prisma);

    await service.record({
      companyId: 'comp-1',
      userId: 'user-1',
      userName: 'admin@erp.com',
      module: 'Employee Management',
      action: 'CREATE',
      description: 'Created employee',
      newValues: { name: 'John', password: 'secret', apiKey: 'key-123' },
    });

    expect(logs.length).toBe(1);
    expect(logs[0].newValues.password).toBe('***MASKED***');
    expect(logs[0].newValues.apiKey).toBe('***MASKED***');

    const summary = await service.getDashboardSummary('comp-1', {});
    expect(summary.totalLogs).toBe(1);

    const csv = await service.exportLogs('comp-1', 'user-1', {}, 'CSV');
    expect(csv.buffer.toString()).toContain('Employee Management');

    const pdf = await service.exportLogs('comp-1', 'user-1', {}, 'PDF');
    expect(pdf.buffer.toString().startsWith('%PDF-1.4')).toBe(true);
  });
});
