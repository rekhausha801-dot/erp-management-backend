import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BranchesService } from './branches.service';

describe('BranchesService', () => {
  const mockPrisma = {
    company: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    branch: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    employee: {
      findFirst: jest.fn(),
    },
  };
  const service = new BranchesService(mockPrisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.company.findUnique.mockResolvedValue({ id: 'c1' });
    mockPrisma.company.findFirst.mockResolvedValue({ id: 'c1' });
    mockPrisma.branch.findUnique.mockResolvedValue(null);
    mockPrisma.branch.findFirst.mockResolvedValue(null);
    mockPrisma.branch.findMany.mockResolvedValue([]);
  });

  it('creates a branch when its branchCode is unique within the company', async () => {
    mockPrisma.branch.create.mockResolvedValue({
      id: 'b1',
      companyId: 'c1',
      branchCode: 'HQ',
      branchName: 'Chennai HQ',
    });

    const result = await service.create('c1', {
      branchCode: 'HQ',
      branchName: 'Chennai HQ',
      location: 'Chennai',
    });

    expect(result.branchCode).toBe('HQ');
    expect(mockPrisma.branch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        branchCode: 'HQ',
        branchName: 'Chennai HQ',
        companyId: 'c1',
        location: 'Chennai',
      }),
      include: { branchManager: true },
    });
  });

  it('generates a new branchCode when the requested code already exists', async () => {
    mockPrisma.branch.findUnique.mockResolvedValue({ id: 'b1' });
    mockPrisma.branch.findMany.mockResolvedValue([{ branchCode: 'HQ' }]);
    mockPrisma.branch.create.mockResolvedValue({
      id: 'b2',
      companyId: 'c1',
      branchCode: 'BR-002',
      branchName: 'Chennai Annex',
    });

    const result = await service.create('c1', {
      branchCode: 'HQ',
      branchName: 'Chennai Annex',
      location: 'Chennai',
    });

    expect(result.branchCode).toBe('BR-002');
    expect(mockPrisma.branch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ branchCode: 'BR-002' }),
      include: { branchManager: true },
    });
  });

  it('enforces company isolation in findOne', async () => {
    mockPrisma.company.findUnique.mockResolvedValue(null);
    mockPrisma.branch.findFirst.mockResolvedValue(null);

    await expect(service.findOne('b1', 'c2')).rejects.toThrow(NotFoundException);
  });
});
