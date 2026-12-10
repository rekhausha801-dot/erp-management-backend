import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateServiceEnquiryDto,
  QueryServiceEnquiryDto,
  UpdateServiceEnquiryDto,
} from './dto/service-enquiry.dto';

@Injectable()
export class ServiceEnquiriesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, userId: string, dto: CreateServiceEnquiryDto) {
    const count = await this.prisma.serviceEnquiry.count({ where: { companyId } });
    const enquiryNo = `ENQ-${String(count + 1).padStart(3, '0')}`;

    return this.prisma.serviceEnquiry.create({
      data: {
        companyId,
        enquiryNo,
        customerId: dto.customerId || null,
        customerName: dto.customerName,
        phone: dto.phone,
        email: dto.email || null,
        serviceType: dto.serviceType,
        description: dto.description || null,
        priority: dto.priority || 'MEDIUM',
        status: 'NEW',
        assignedTo: dto.assignedTo || null,
        notes: dto.remarks || null,
        createdBy: userId,
      } as any,
    });
  }

  async findAll(companyId: string, query: QueryServiceEnquiryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = { companyId };
    if (query.status) where.status = query.status;
    if (query.serviceType) where.serviceType = query.serviceType;
    if (query.assignedTo) where.assignedTo = query.assignedTo;
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { enquiryNo: { contains: s, mode: 'insensitive' } },
        { customerName: { contains: s, mode: 'insensitive' } },
        { phone: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.serviceEnquiry.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.serviceEnquiry.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async findOne(companyId: string, id: string) {
    const item = await this.prisma.serviceEnquiry.findFirst({
      where: { id, companyId },
    });
    if (!item) throw new NotFoundException('Service enquiry not found.');
    return item;
  }

  async update(companyId: string, id: string, dto: UpdateServiceEnquiryDto) {
    await this.findOne(companyId, id);
    return this.prisma.serviceEnquiry.update({
      where: { id },
      data: { ...dto } as any,
    });
  }

  async assign(companyId: string, id: string, assignedTo: string) {
    await this.findOne(companyId, id);
    return this.prisma.serviceEnquiry.update({
      where: { id },
      data: { assignedTo, status: 'UNDER_REVIEW' } as any,
    });
  }

  async approve(companyId: string, id: string) {
    await this.findOne(companyId, id);
    return this.prisma.serviceEnquiry.update({
      where: { id },
      data: { status: 'APPROVED' } as any,
    });
  }

  async reject(companyId: string, id: string, reason: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('Rejection reason is mandatory.');
    }
    await this.findOne(companyId, id);
    return this.prisma.serviceEnquiry.update({
      where: { id },
      data: { status: 'REJECTED', notes: reason } as any,
    });
  }

  async convertToServiceRequest(companyId: string, id: string, userId: string) {
    const enq: any = await this.findOne(companyId, id);
    if (enq.status !== 'APPROVED') {
      throw new BadRequestException('Only APPROVED enquiries can be converted.');
    }

    const count = await this.prisma.serviceRequest.count({ where: { companyId } });
    const requestNumber = `SR-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.serviceRequest.create({
      data: {
        companyId,
        requestNumber,
        customerId: enq.customerId,
        title: `${enq.serviceType} (${enq.enquiryNo})`,
        description: enq.description || enq.serviceType,
        priority: enq.priority || 'MEDIUM',
        status: 'PENDING',
        createdBy: userId,
      } as any,
    });
  }

  async exportEnquiries(companyId: string, query: QueryServiceEnquiryDto, format: 'excel' | 'pdf' = 'excel') {
    const res = await this.findAll(companyId, { ...query, limit: 1000 });
    const rows = res.items;

    if (format === 'pdf') {
      const lines = [
        'Service Enquiries Report',
        `Total: ${rows.length}`,
        ...rows.slice(0, 40).map((r: any) => `${r.enquiryNo} | ${r.customerName} | ${r.serviceType} | ${r.status}`),
      ];
      const stream = ['BT', '/F1 10 Tf', '40 760 Td', '14 TL', ...lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`), 'ET'].join('\n');
      const pdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000500 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n570\n%%EOF`;
      return { buffer: Buffer.from(pdf, 'utf-8'), contentType: 'application/pdf', fileName: 'service-enquiries.pdf' };
    }

    const header = ['Enquiry ID', 'Customer Name', 'Phone Number', 'Service Type', 'Status', 'Assigned To'].join(',');
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      header,
      ...rows.map((r: any) => [esc(r.enquiryNo), esc(r.customerName), esc(r.phone), esc(r.serviceType), esc(r.status), esc(r.assignedTo || 'Unassigned')].join(',')),
    ].join('\r\n');
    return { buffer: Buffer.from(csv, 'utf-8'), contentType: 'text/csv; charset=utf-8', fileName: 'service-enquiries.csv' };
  }
}
