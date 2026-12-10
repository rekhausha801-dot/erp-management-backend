import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCustomerContactDto,
  QueryCustomerContactDto,
  UpdateCustomerContactDto,
} from './dto/customer-contact.dto';

@Injectable()
export class CustomerContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, userId: string, dto: CreateCustomerContactDto) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: dto.customerId, companyId },
      select: { id: true },
    });
    if (!customer) {
      throw new BadRequestException('Customer not found in the authenticated company.');
    }

    const contactCode = dto.contactCode?.trim() || `CON-${Date.now().toString().slice(-6)}`;

    return this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.customerContact.updateMany({
          where: { companyId, customerId: dto.customerId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      return tx.customerContact.create({
        data: {
          companyId,
          customerId: dto.customerId,
          contactCode,
          name: dto.name.trim(),
          department: dto.department || null,
          role: dto.role || null,
          email: dto.email || null,
          phone: dto.phone.trim(),
          alternatePhone: dto.alternatePhone || null,
          isPrimary: Boolean(dto.isPrimary),
          status: dto.status || 'ACTIVE',
          notes: dto.notes || null,
          createdBy: userId,
          updatedBy: userId,
        },
        include: { customer: { select: { id: true, name: true } } },
      });
    });
  }

  async findAll(companyId: string, query: QueryCustomerContactDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = { companyId };
    if (query.customerId) where.customerId = query.customerId;
    if (query.department) where.department = query.department;
    if (query.role) where.role = query.role;
    if (query.status) where.status = query.status;
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { phone: { contains: s, mode: 'insensitive' } },
        { contactCode: { contains: s, mode: 'insensitive' } },
        { customer: { name: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.customerContact.findMany({
        where,
        include: { customer: { select: { id: true, name: true, email: true, phone: true } } },
        skip,
        take: limit,
        orderBy: { createdAt: query.sortOrder === 'asc' ? 'asc' : 'desc' },
      }),
      this.prisma.customerContact.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async findByCustomer(companyId: string, customerId: string) {
    return this.prisma.customerContact.findMany({
      where: { companyId, customerId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(companyId: string, id: string) {
    const contact = await this.prisma.customerContact.findFirst({
      where: { id, companyId },
      include: { customer: true },
    });
    if (!contact) throw new NotFoundException('Contact person not found.');
    return contact;
  }

  async update(companyId: string, id: string, userId: string, dto: UpdateCustomerContactDto) {
    const existing = await this.findOne(companyId, id);

    return this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.customerContact.updateMany({
          where: { companyId, customerId: existing.customerId, isPrimary: true, id: { not: id } },
          data: { isPrimary: false },
        });
      }

      return tx.customerContact.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.department !== undefined ? { department: dto.department } : {}),
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.alternatePhone !== undefined ? { alternatePhone: dto.alternatePhone } : {}),
          ...(dto.isPrimary !== undefined ? { isPrimary: dto.isPrimary } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          updatedBy: userId,
        },
        include: { customer: { select: { id: true, name: true } } },
      });
    });
  }

  async setPrimary(companyId: string, id: string, userId: string) {
    const existing = await this.findOne(companyId, id);
    return this.prisma.$transaction(async (tx) => {
      await tx.customerContact.updateMany({
        where: { companyId, customerId: existing.customerId, isPrimary: true },
        data: { isPrimary: false },
      });
      return tx.customerContact.update({
        where: { id },
        data: { isPrimary: true, updatedBy: userId },
      });
    });
  }

  async updateStatus(companyId: string, id: string, userId: string, status: string) {
    await this.findOne(companyId, id);
    return this.prisma.customerContact.update({
      where: { id },
      data: { status, updatedBy: userId },
    });
  }

  async remove(companyId: string, id: string) {
    await this.findOne(companyId, id);
    await this.prisma.customerContact.delete({ where: { id } });
    return { deleted: true, id };
  }

  async getDashboard(companyId: string) {
    const [totalContacts, activeContacts, primaryContacts, grouped] = await Promise.all([
      this.prisma.customerContact.count({ where: { companyId } }),
      this.prisma.customerContact.count({ where: { companyId, status: 'ACTIVE' } }),
      this.prisma.customerContact.count({ where: { companyId, isPrimary: true } }),
      this.prisma.customerContact.groupBy({
        by: ['customerId'],
        where: { companyId },
        _count: { id: true },
      }),
    ]);

    const multiContactCompanies = grouped.filter((g) => g._count.id > 1).length;

    return {
      totalContacts,
      activeContacts,
      primaryContacts,
      multiContactCompanies,
    };
  }
}
