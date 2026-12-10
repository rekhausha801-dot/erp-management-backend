import { AuditService } from './audit.service';

describe('AuditService', () => {
  const mockPrisma: any = {
    auditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  };
  const service = new AuditService(mockPrisma);

  it('records audit log entry', async () => {
    mockPrisma.auditLog.create.mockResolvedValue({ id: 'a1', action: 'LOGIN', module: 'AUTH' });
    const res = await service.log({ companyId: 'c1', userId: 'u1', action: 'LOGIN', module: 'AUTH' });
    expect(res.action).toBe('LOGIN');
    expect(mockPrisma.auditLog.create).toHaveBeenCalled();
  });
});
