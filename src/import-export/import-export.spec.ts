import { ForbiddenException } from '@nestjs/common';
import { ImportExportOperationType, ImportExportStatus } from '@prisma/client';
import { ImportExportService } from './import-export.service';

describe('ImportExport Backend', () => {
  const companyId = 'comp-1';
  const userId = 'user-1';

  const makePrismaMock = () => {
    const ops: any[] = [];
    const customers: any[] = [];
    const jobs: any[] = [];

    return {
      _ops: ops,
      _customers: customers,
      importExportOperation: {
        count: jest.fn(async ({ where }: any) => {
          return ops.filter((o) => {
            if (where?.companyId && o.companyId !== where.companyId) return false;
            if (where?.operationType && o.operationType !== where.operationType) return false;
            if (where?.status && o.status !== where.status) return false;
            return true;
          }).length;
        }),
        findMany: jest.fn(async ({ where, skip = 0, take = 10 }: any) =>
          ops.filter((o) => !where?.companyId || o.companyId === where.companyId).slice(skip, skip + take),
        ),
        create: jest.fn(async ({ data }: any) => {
          const op = { id: `op-${ops.length + 1}`, ...data, createdAt: new Date() };
          ops.push(op);
          return op;
        }),
        findFirst: jest.fn(async ({ where }: any) => ops.find((o) => o.id === where.id) || null),
      },
      importExportError: {
        findMany: jest.fn(async () => []),
      },
      importExportJob: {
        findMany: jest.fn(async () => jobs),
        create: jest.fn(async ({ data }: any) => {
          const j = { id: `job-${jobs.length + 1}`, ...data };
          jobs.push(j);
          return j;
        }),
      },
      employee: {
        findFirst: jest.fn(async () => null),
        findMany: jest.fn(async () => [{ id: 'emp-1', employeeId: 'EMP-001', firstName: 'A', lastName: 'B' }]),
      },
      customer: {
        create: jest.fn(async ({ data }: any) => {
          customers.push(data);
          return data;
        }),
        findMany: jest.fn(async () => customers),
      },
    } as any;
  };

  it('parses CSV, previews & validates rows, confirms import, exports CSV/PDF, enforces Payroll/Finance RBAC, and computes dashboard summary', async () => {
    const prisma = makePrismaMock();
    const service = new ImportExportService(prisma);

    // 1. Parse CSV
    const parsed = service.parseUploadedFile('customers.csv', Buffer.from('name,email\nAcme,acme@test.com\n,bad-email'));
    expect(parsed.length).toBe(2);

    // 2. Preview validation
    const preview = await service.previewImport(companyId, {
      moduleType: 'Customer',
      fileName: 'customers.csv',
      records: parsed,
    });
    expect(preview.validCount).toBe(1);
    expect(preview.invalidCount).toBe(1);

    // 3. Confirm import
    const op = await service.confirmImport(companyId, userId, {
      moduleType: 'Customer',
      fileName: 'customers.csv',
      records: parsed,
    });
    expect(op.status).toBe(ImportExportStatus.PARTIALLY_COMPLETED);
    expect(prisma._customers.length).toBe(1);

    // 4. Export RBAC check
    await expect(
      service.exportData(companyId, userId, 'STAFF', { moduleType: 'Payroll', fileFormat: 'CSV' }),
    ).rejects.toThrow(ForbiddenException);

    // 5. Export PDF
    const exported = await service.exportData(companyId, userId, 'ADMIN', {
      moduleType: 'Customer',
      fileFormat: 'PDF',
    });
    expect(exported.buffer.toString().startsWith('%PDF-1.4')).toBe(true);

    // 6. Dashboard summary
    const summary = await service.getDashboardSummary(companyId);
    expect(summary.totalImports).toBe(1);
    expect(summary.totalExports).toBe(1);
  });
});
