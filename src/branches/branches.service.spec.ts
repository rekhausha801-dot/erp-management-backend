import { ConflictException, NotFoundException } from '@nestjs/common';
import { BranchesService } from './branches.service';

describe('BranchesService', () => {
  const mockPrisma: any = {
    branch: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  const service = new BranchesService(mockPrisma);

  beforeEach(() => jest.clearAllMocks());

  it('creates a branch when code is unique within company', async () => {
    mockPrisma.branch.findUnique.mockResolvedValue(null);
    mockPrisma.branch.create.mockResolvedValue({ id: 'b1', companyId: 'c1', code: 'HQ', name: 'Chennai HQ' });

    const res = await service.create('c1', { code: 'HQ', name: 'Chennai HQ' });
    expect(res.code).toBe('HQ');
    expect(mockPrisma.branch.create).toHaveBeenCalledWith({ data: { companyId: 'c1', code: 'HQ', name: 'Chennai HQ' } });
  });

  it('throws ConflictException on duplicate branch code in same company', async () => {
    mockPrisma.branch.findUnique.mockResolvedValue({ id: 'b1' });
    await expect(service.create('c1', { code: 'HQ', name: 'Duplicate' })).rejects.toThrow(ConflictException);
  });

  it('enforces company isolation in findOne', async () => {
    mockPrisma.branch.findFirst.mockResolvedValue(null);
    await expect(service.findOne('c2', 'b1')).rejects.toThrow(NotFoundException);
  });
});
