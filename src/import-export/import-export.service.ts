import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ImportExportOperationType,
  ImportExportStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ConfirmImportDto,
  CreateImportExportJobDto,
  ExportDataDto,
  PreviewImportDto,
  QueryImportExportDto,
  UpdateImportExportJobDto,
} from './dto/import-export.dto';

export const SUPPORTED_IMPORT_EXPORT_MODULES = [
  'Employee',
  'Customer',
  'Supplier',
  'Inventory',
  'Spare Parts',
  'Services',
  'Service Requests',
  'Attendance',
  'Leave',
  'Payroll',
  'Finance',
] as const;

const RESTRICTED_MODULES = new Set(['Payroll', 'Finance']);
const FINANCE_ROLES = new Set(['SUPER_ADMIN', 'SUPERADMIN', 'ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT', 'FINANCE']);

@Injectable()
export class ImportExportService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardSummary(companyId: string) {
    const [totalImports, totalExports, successfulOperations, failedOperations] =
      await Promise.all([
        this.prisma.importExportOperation.count({
          where: { companyId, operationType: ImportExportOperationType.IMPORT },
        }),
        this.prisma.importExportOperation.count({
          where: { companyId, operationType: ImportExportOperationType.EXPORT },
        }),
        this.prisma.importExportOperation.count({
          where: { companyId, status: ImportExportStatus.COMPLETED },
        }),
        this.prisma.importExportOperation.count({
          where: { companyId, status: ImportExportStatus.FAILED },
        }),
      ]);

    const totalOperations = totalImports + totalExports;
    const successRate =
      totalOperations > 0
        ? Number(((successfulOperations / totalOperations) * 100).toFixed(1))
        : 0;

    return {
      totalImports,
      totalExports,
      successfulOperations,
      failedOperations,
      successRate,
    };
  }

  async listOperations(companyId: string, query: QueryImportExportDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: Prisma.ImportExportOperationWhereInput = { companyId };
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { id: { contains: s, mode: 'insensitive' } },
        { fileName: { contains: s, mode: 'insensitive' } },
        { moduleType: { contains: s, mode: 'insensitive' } },
      ];
    }
    if (query.operationType) where.operationType = query.operationType;
    if (query.moduleType) where.moduleType = query.moduleType;
    if (query.status) where.status = query.status;
    if (query.processedBy) where.processedBy = query.processedBy;
    if (query.createdFrom || query.createdTo) {
      where.createdAt = {
        ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}),
        ...(query.createdTo ? { lte: new Date(query.createdTo) } : {}),
      };
    }

    const allowedSort = new Set(['fileName', 'moduleType', 'status', 'totalRecords', 'createdAt']);
    const sortBy = allowedSort.has(query.sortBy || '') ? query.sortBy! : 'createdAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.prisma.importExportOperation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.importExportOperation.count({ where }),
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

  async getOperation(companyId: string, id: string) {
    const op = await this.prisma.importExportOperation.findFirst({
      where: { id, companyId },
      include: { errors: { orderBy: { rowNumber: 'asc' }, take: 100 } },
    });
    if (!op) throw new NotFoundException('Import/Export operation not found.');
    return op;
  }

  async getOperationErrors(companyId: string, id: string) {
    await this.getOperation(companyId, id);
    return this.prisma.importExportError.findMany({
      where: { operationId: id },
      orderBy: { rowNumber: 'asc' },
    });
  }

  parseUploadedFile(fileName: string, buffer: Buffer): Record<string, any>[] {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    const content = buffer.toString('utf-8').trim();
    if (!content) return [];

    if (ext === 'json') {
      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [parsed];
    }

    if (ext === 'csv') {
      const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) return [];
      const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
      return lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const row: Record<string, any> = {};
        headers.forEach((h, idx) => {
          row[h] = cols[idx] ?? '';
        });
        return row;
      });
    }

    throw new BadRequestException(`Unsupported file extension ".${ext}". Use CSV or JSON.`);
  }

  async previewImport(companyId: string, dto: PreviewImportDto) {
    const errors: { rowNumber: number; columnName: string; invalidValue: string; errorMessage: string }[] = [];
    const validRows: Record<string, any>[] = [];
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (let i = 0; i < dto.records.length; i++) {
      const row = dto.records[i];
      const rowNum = i + 1;
      let rowValid = true;

      if (dto.moduleType === 'Employee') {
        if (!row.firstName && !row.name) {
          errors.push({ rowNumber: rowNum, columnName: 'firstName', invalidValue: '', errorMessage: 'Employee name is required' });
          rowValid = false;
        }
        if (row.email && !emailRegex.test(String(row.email))) {
          errors.push({ rowNumber: rowNum, columnName: 'email', invalidValue: String(row.email), errorMessage: 'Invalid email format' });
          rowValid = false;
        }
        if (row.employeeCode) {
          const dup = await this.prisma.employee.findFirst({
            where: { companyId, employeeCode: String(row.employeeCode) },
            select: { id: true },
          });
          if (dup) {
            errors.push({ rowNumber: rowNum, columnName: 'employeeCode', invalidValue: String(row.employeeCode), errorMessage: 'Duplicate employee code' });
            rowValid = false;
          }
        }
      } else if (dto.moduleType === 'Customer') {
        if (!row.name) {
          errors.push({ rowNumber: rowNum, columnName: 'name', invalidValue: '', errorMessage: 'Customer name is required' });
          rowValid = false;
        }
        if (row.email && !emailRegex.test(String(row.email))) {
          errors.push({ rowNumber: rowNum, columnName: 'email', invalidValue: String(row.email), errorMessage: 'Invalid email format' });
          rowValid = false;
        }
      } else if (dto.moduleType === 'Supplier') {
        if (!row.name) {
          errors.push({ rowNumber: rowNum, columnName: 'name', invalidValue: '', errorMessage: 'Supplier name is required' });
          rowValid = false;
        }
      } else if (dto.moduleType === 'Spare Parts' || dto.moduleType === 'Inventory') {
        if (!row.name) {
          errors.push({ rowNumber: rowNum, columnName: 'name', invalidValue: '', errorMessage: 'Item name is required' });
          rowValid = false;
        }
      }

      if (rowValid) validRows.push(row);
    }

    return {
      totalRecords: dto.records.length,
      validCount: validRows.length,
      invalidCount: dto.records.length - validRows.length,
      validRows,
      errors,
    };
  }

  async confirmImport(companyId: string, userId: string, dto: ConfirmImportDto) {
    const preview = await this.previewImport(companyId, dto);
    const startedAt = new Date();
    let inserted = 0;

    for (const row of preview.validRows) {
      if (dto.moduleType === 'Customer') {
        await this.prisma.customer.create({
          data: {
            companyId,
            name: String(row.name),
            email: row.email ? String(row.email) : null,
            phone: row.phone ? String(row.phone) : null,
            address: row.address ? String(row.address) : null,
          },
        });
        inserted++;
      } else if (dto.moduleType === 'Supplier') {
        await this.prisma.supplier.create({
          data: {
            companyId,
            name: String(row.name),
            email: row.email ? String(row.email) : null,
            phone: row.phone ? String(row.phone) : null,
            address: row.address ? String(row.address) : null,
          },
        });
        inserted++;
      } else if (dto.moduleType === 'Spare Parts' || dto.moduleType === 'Inventory') {
        await this.prisma.sparePart.create({
          data: {
            companyId,
            partName: String(row.name || row.partName),
            partCode: row.sku ? String(row.sku) : `SKU-${Date.now()}-${inserted}`,
            quantity: Number(row.quantity) || 0,
            unitPrice: Number(row.unitPrice) || 0,
          } as any,
        });
        inserted++;
      }
    }

    const failedRecords = preview.invalidCount;
    const status =
      inserted === 0 && failedRecords > 0
        ? ImportExportStatus.FAILED
        : failedRecords > 0
        ? ImportExportStatus.PARTIALLY_COMPLETED
        : ImportExportStatus.COMPLETED;

    const operation = await this.prisma.importExportOperation.create({
      data: {
        companyId,
        operationType: ImportExportOperationType.IMPORT,
        moduleType: dto.moduleType,
        fileName: dto.fileName,
        fileFormat: dto.fileFormat || 'CSV',
        totalRecords: preview.totalRecords,
        successfulRecords: inserted,
        failedRecords,
        status,
        processedBy: userId,
        startedAt,
        completedAt: new Date(),
        errors: {
          create: preview.errors.map((e) => ({
            rowNumber: e.rowNumber,
            columnName: e.columnName,
            invalidValue: e.invalidValue,
            errorMessage: e.errorMessage,
          })),
        },
      },
      include: { errors: true },
    });

    return operation;
  }

  async exportData(companyId: string, userId: string, userRole: string, dto: ExportDataDto) {
    if (RESTRICTED_MODULES.has(dto.moduleType) && !FINANCE_ROLES.has((userRole || '').toUpperCase())) {
      throw new ForbiddenException(`You are not authorized to export ${dto.moduleType} data.`);
    }

    let rows: Record<string, any>[] = [];
    if (dto.moduleType === 'Employee') {
      rows = await this.prisma.employee.findMany({
        where: { companyId },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true, phone: true, isActive: true, createdAt: true },
        take: 1000,
      });
    } else if (dto.moduleType === 'Customer') {
      rows = await this.prisma.customer.findMany({
        where: { companyId },
        select: { id: true, name: true, email: true, phone: true, address: true, createdAt: true },
        take: 1000,
      });
    } else if (dto.moduleType === 'Supplier') {
      rows = await this.prisma.supplier.findMany({
        where: { companyId },
        select: { id: true, name: true, email: true, phone: true, address: true, createdAt: true },
        take: 1000,
      });
    } else if (dto.moduleType === 'Spare Parts' || dto.moduleType === 'Inventory') {
      rows = await this.prisma.sparePart.findMany({
        where: { companyId },
        take: 1000,
      });
    }

    const fileName = `${dto.moduleType.toLowerCase().replace(/\s+/g, '_')}_export.${dto.fileFormat.toLowerCase()}`;
    let buffer: Buffer;
    let contentType = 'text/csv; charset=utf-8';

    if (dto.fileFormat === 'JSON') {
      buffer = Buffer.from(JSON.stringify(rows, null, 2), 'utf-8');
      contentType = 'application/json';
    } else if (dto.fileFormat === 'PDF') {
      const lines = [
        `${dto.moduleType} Export Report`,
        `Total Records: ${rows.length}`,
        ...rows.slice(0, 40).map((r) => JSON.stringify(r).slice(0, 90)),
      ];
      const stream = ['BT', '/F1 10 Tf', '40 760 Td', '14 TL', ...lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`), 'ET'].join('\n');
      const header = '%PDF-1.4\n';
      const obj1 = '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n';
      const obj2 = '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n';
      const obj3 = '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n';
      const obj4 = `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf-8')} >>\nstream\n${stream}\nendstream\nendobj\n`;
      const obj5 = '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n';

      const off1 = Buffer.byteLength(header, 'utf-8');
      const off2 = off1 + Buffer.byteLength(obj1, 'utf-8');
      const off3 = off2 + Buffer.byteLength(obj2, 'utf-8');
      const off4 = off3 + Buffer.byteLength(obj3, 'utf-8');
      const off5 = off4 + Buffer.byteLength(obj4, 'utf-8');
      const xrefOffset = off5 + Buffer.byteLength(obj5, 'utf-8');
      const pad = (n: number) => String(n).padStart(10, '0');

      const pdf =
        header +
        obj1 +
        obj2 +
        obj3 +
        obj4 +
        obj5 +
        `xref\n0 6\n0000000000 65535 f \n${pad(off1)} 00000 n \n${pad(off2)} 00000 n \n${pad(off3)} 00000 n \n${pad(off4)} 00000 n \n${pad(off5)} 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
      buffer = Buffer.from(pdf, 'utf-8');
      contentType = 'application/pdf';
    } else {
      const headers = rows.length > 0 ? Object.keys(rows[0]) : ['id'];
      const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => esc(r[h])).join(',')),
      ];
      buffer = Buffer.from(csvLines.join('\r\n'), 'utf-8');
    }

    const operation = await this.prisma.importExportOperation.create({
      data: {
        companyId,
        operationType: ImportExportOperationType.EXPORT,
        moduleType: dto.moduleType,
        fileName,
        fileFormat: dto.fileFormat,
        totalRecords: rows.length,
        successfulRecords: rows.length,
        failedRecords: 0,
        status: ImportExportStatus.COMPLETED,
        processedBy: userId,
        startedAt: new Date(),
        completedAt: new Date(),
      },
    });

    return { operation, buffer, contentType, fileName };
  }

  async listJobs(companyId: string) {
    return this.prisma.importExportJob.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createJob(companyId: string, userId: string, dto: CreateImportExportJobDto) {
    return this.prisma.importExportJob.create({
      data: {
        companyId,
        jobName: dto.jobName,
        module: dto.module,
        fileFormat: dto.fileFormat,
        configuration: dto.configuration || undefined,
        status: dto.status || 'ACTIVE',
        createdBy: userId,
      },
    });
  }

  async updateJob(companyId: string, id: string, dto: UpdateImportExportJobDto) {
    const existing = await this.prisma.importExportJob.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Import/Export job not found.');
    return this.prisma.importExportJob.update({
      where: { id },
      data: { ...dto },
    });
  }

  async deleteJob(companyId: string, id: string) {
    const existing = await this.prisma.importExportJob.findFirst({ where: { id, companyId } });
    if (!existing) throw new NotFoundException('Import/Export job not found.');
    await this.prisma.importExportJob.delete({ where: { id } });
    return { deleted: true, id };
  }
}
