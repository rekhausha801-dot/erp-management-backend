import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReportQueryDto } from './dto/report-query.dto';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getExecutiveOverview(companyId: string) {
    const [
      employeesCount,
      customersCount,
      salesTotal,
      serviceRequestsCount,
      inventoryItemsCount,
      expensesTotal,
    ] = await Promise.all([
      this.prisma.employee.count({ where: { companyId, isActive: true } }),
      this.prisma.customer.count({ where: { companyId, isActive: true } }),
      this.prisma.salesInvoice.aggregate({
        where: { companyId },
        _sum: { total: true },
      }),
      this.prisma.serviceRequest.count({ where: { companyId } }),
      this.prisma.inventoryItem.count({ where: { companyId, isActive: true } }),
      this.prisma.expense.aggregate({
        where: { companyId },
        _sum: { total: true },
      }),
    ]);

    return {
      employeesCount,
      customersCount,
      salesRevenue: Number(salesTotal._sum.total ?? 0),
      serviceRequestsCount,
      inventoryItemsCount,
      totalExpenses: Number(expensesTotal._sum.total ?? 0),
    };
  }

  private resolveDateRange(query: ReportQueryDto): { gte?: Date; lte?: Date } | undefined {
    const now = new Date();
    if (query.fromDate || query.toDate) {
      return {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
      };
    }
    if (query.period === 'monthly') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { gte: start, lte: now };
    }
    if (query.period === 'quarterly') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      const start = new Date(now.getFullYear(), qMonth, 1);
      return { gte: start, lte: now };
    }
    if (query.period === 'yearly') {
      const start = new Date(now.getFullYear(), 0, 1);
      return { gte: start, lte: now };
    }
    return undefined;
  }

  async getDashboardSummary(companyId: string, query: ReportQueryDto) {
    const dateRange = this.resolveDateRange(query);

    const [invoiceAgg, paymentAgg, expenseAgg] = await Promise.all([
      this.prisma.invoice.aggregate({
        where: {
          companyId,
          ...(dateRange ? { invoiceDate: dateRange } : {}),
        },
        _sum: { total: true, taxAmount: true, paidAmount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          companyId,
          ...(dateRange ? { paymentDate: dateRange } : {}),
        },
        _sum: { amount: true },
      }),
      this.prisma.expense.aggregate({
        where: {
          companyId,
          ...(dateRange ? { expenseDate: dateRange } : {}),
        },
        _sum: { total: true },
      }),
    ]);

    const totalServiceIncome = Number(invoiceAgg._sum.total ?? 0);
    const totalExpenses = Number(expenseAgg._sum.total ?? 0);
    const totalPaymentsReceived = Number(paymentAgg._sum.amount ?? 0);
    const totalPaidOnInvoices = Number(invoiceAgg._sum.paidAmount ?? 0);
    const totalPendingPayments = Math.max(0, totalServiceIncome - totalPaidOnInvoices);
    const totalGstCollected = Number(invoiceAgg._sum.taxAmount ?? 0);
    const netProfitLoss = totalServiceIncome - totalExpenses;

    return {
      totalServiceIncome,
      totalExpenses,
      totalPaymentsReceived,
      totalPendingPayments,
      netProfitLoss,
      totalGstCollected,
    };
  }

  async getServiceIncomeReport(companyId: string, query: ReportQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const dateRange = this.resolveDateRange(query);

    const where: any = {
      companyId,
      ...(dateRange ? { invoiceDate: dateRange } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.paymentStatus ? { status: query.paymentStatus } : {}),
      ...(query.search?.trim()
        ? { invoiceNumber: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { customer: { select: { id: true, name: true } } },
        skip,
        take: limit,
        orderBy: { invoiceDate: query.sortOrder === 'asc' ? 'asc' : 'desc' },
      }),
      this.prisma.invoice.count({ where }),
    ]);

    const items = rows.map((inv: any) => {
      const totalAmount = Number(inv.total ?? 0);
      const paidAmount = Number(inv.paidAmount ?? 0);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        customerName: inv.customer?.name || 'N/A',
        customerId: inv.customerId,
        serviceName: inv.notes || 'Service Invoice',
        serviceOrderId: inv.serviceRequestId || '-',
        subtotal: Number(inv.subtotal ?? 0),
        gstAmount: Number(inv.taxAmount ?? 0),
        totalAmount,
        paidAmount,
        outstandingAmount: Math.max(0, totalAmount - paidAmount),
        paymentStatus: inv.status,
      };
    });

    const totalServiceIncome = items.reduce((s, i) => s + i.totalAmount, 0);

    return {
      items,
      summary: { totalServiceIncome, count: total },
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getExpenseReport(companyId: string, query: ReportQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const dateRange = this.resolveDateRange(query);

    const where: any = {
      companyId,
      ...(dateRange ? { expenseDate: dateRange } : {}),
      ...(query.expenseCategory ? { category: query.expenseCategory } : {}),
      ...(query.paymentStatus ? { status: query.paymentStatus } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { id: { contains: query.search.trim(), mode: 'insensitive' } },
              { description: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        skip,
        take: limit,
        orderBy: { expenseDate: query.sortOrder === 'asc' ? 'asc' : 'desc' },
      }),
      this.prisma.expense.count({ where }),
    ]);

    const items = rows.map((e: any) => ({
      id: e.id,
      expenseId: e.expenseNumber || e.id,
      expenseDate: e.expenseDate,
      expenseCategory: e.category,
      description: e.description || '-',
      supplierVendor: e.vendorName || '-',
      referenceNumber: e.referenceNumber || '-',
      paymentMethod: e.paymentMethod || '-',
      amount: Number(e.amount ?? 0),
      gstAmount: Number(e.taxAmount ?? 0),
      totalAmount: Number(e.total ?? 0),
      paymentStatus: e.status,
      createdBy: e.createdBy || '-',
    }));

    const totalExpenses = items.reduce((s, i) => s + i.totalAmount, 0);

    return {
      items,
      summary: { totalExpenses, count: total },
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getPaymentReport(companyId: string, query: ReportQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const dateRange = this.resolveDateRange(query);

    const where: any = {
      companyId,
      ...(dateRange ? { paymentDate: dateRange } : {}),
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(query.paymentStatus ? { status: query.paymentStatus } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { paymentNumber: { contains: query.search.trim(), mode: 'insensitive' } },
              { referenceNumber: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: {
          invoice: {
            select: {
              invoiceNumber: true,
              total: true,
              paidAmount: true,
              customer: { select: { name: true } },
            },
          },
        },
        skip,
        take: limit,
        orderBy: { paymentDate: query.sortOrder === 'asc' ? 'asc' : 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    const items = rows.map((p: any) => {
      const invoiceAmount = Number(p.invoice?.total ?? 0);
      const paidAmount = Number(p.amount ?? 0);
      const totalPaid = Number(p.invoice?.paidAmount ?? paidAmount);
      return {
        id: p.id,
        paymentId: p.id,
        receiptNumber: p.paymentNumber || p.id,
        invoiceNumber: p.invoice?.invoiceNumber || '-',
        customerName: p.invoice?.customer?.name || '-',
        paymentDate: p.paymentDate,
        paymentMethod: p.paymentMethod,
        transactionReference: p.referenceNumber || '-',
        invoiceAmount,
        paidAmount,
        remainingAmount: Math.max(0, invoiceAmount - totalPaid),
        paymentStatus: p.status || 'COMPLETED',
      };
    });

    const totalPaymentsReceived = items.reduce((s, i) => s + i.paidAmount, 0);

    return {
      items,
      summary: { totalPaymentsReceived, count: total },
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getPendingPaymentReport(companyId: string, query: ReportQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const now = new Date();

    const where: any = {
      companyId,
      status: { notIn: ['PAID', 'CANCELLED'] },
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search?.trim()
        ? { invoiceNumber: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { customer: { select: { name: true, phone: true, email: true } } },
        skip,
        take: limit,
        orderBy: { dueDate: 'asc' },
      }),
      this.prisma.invoice.count({ where }),
    ]);

    const items = rows
      .map((inv: any) => {
        const invoiceAmount = Number(inv.total ?? 0);
        const paidAmount = Number(inv.paidAmount ?? 0);
        const outstandingAmount = Math.max(0, invoiceAmount - paidAmount);
        const dueDate = inv.dueDate ? new Date(inv.dueDate) : null;
        const daysOverdue =
          dueDate && outstandingAmount > 0 && now > dueDate
            ? Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))
            : 0;

        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customer?.name || '-',
          customerContact: inv.customer?.phone || inv.customer?.email || '-',
          invoiceDate: inv.invoiceDate,
          dueDate: inv.dueDate,
          invoiceAmount,
          paidAmount,
          outstandingAmount,
          daysOverdue,
          paymentStatus: daysOverdue > 0 ? 'OVERDUE' : inv.status,
        };
      })
      .filter((i) => i.outstandingAmount > 0);

    return {
      items,
      summary: {
        totalOutstanding: items.reduce((s, i) => s + i.outstandingAmount, 0),
        overdueCount: items.filter((i) => i.daysOverdue > 0).length,
      },
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getProfitLossReport(companyId: string, query: ReportQueryDto) {
    const dateRange = this.resolveDateRange(query);

    const [invoiceAgg, expenses] = await Promise.all([
      this.prisma.invoice.aggregate({
        where: {
          companyId,
          status: { not: 'CANCELLED' },
          ...(dateRange ? { invoiceDate: dateRange } : {}),
        },
        _sum: { subtotal: true, total: true },
      }),
      this.prisma.expense.findMany({
        where: {
          companyId,
          ...(dateRange ? { expenseDate: dateRange } : {}),
        },
        select: { category: true, total: true },
      }),
    ]);

    const totalServiceRevenue = Number(invoiceAgg._sum.subtotal ?? invoiceAgg._sum.total ?? 0);
    const totalRevenue = totalServiceRevenue;

    const categoryTotals: Record<string, number> = {};
    let totalExpenses = 0;
    for (const exp of expenses) {
      const val = Number(exp.total ?? 0);
      totalExpenses += val;
      const cat = exp.category || 'Other';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + val;
    }

    const netProfitLoss = totalRevenue - totalExpenses;
    const profitMarginPercent =
      totalRevenue > 0 ? Number(((netProfitLoss / totalRevenue) * 100).toFixed(2)) : 0;

    return {
      period: query.period || 'custom',
      totalServiceRevenue,
      otherRevenue: 0,
      totalRevenue,
      expenseBreakdown: categoryTotals,
      totalExpenses,
      netProfit: netProfitLoss >= 0 ? netProfitLoss : 0,
      netLoss: netProfitLoss < 0 ? Math.abs(netProfitLoss) : 0,
      profitMarginPercent,
    };
  }

  async getGstReport(companyId: string, query: ReportQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const dateRange = this.resolveDateRange(query);

    const where: any = {
      companyId,
      status: { not: 'CANCELLED' },
      ...(dateRange ? { invoiceDate: dateRange } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { customer: { select: { name: true } } },
        skip,
        take: limit,
        orderBy: { invoiceDate: 'desc' },
      }),
      this.prisma.invoice.count({ where }),
    ]);

    const items = rows.map((inv: any) => {
      const taxableAmount = Number(inv.subtotal ?? 0);
      const totalGst = Number(inv.taxAmount ?? 0);
      const gstRate = taxableAmount > 0 ? Number(((totalGst / taxableAmount) * 100).toFixed(2)) : 0;
      const cgst = Number((totalGst / 2).toFixed(2));
      const sgst = Number((totalGst / 2).toFixed(2));
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        customerName: inv.customer?.name || '-',
        customerGstin: '-',
        placeOfSupply: 'Intra-State',
        gstRegistrationType: 'Regular',
        taxableAmount,
        gstRate,
        cgst,
        sgst,
        igst: 0,
        totalGst,
        invoiceTotal: Number(inv.total ?? 0),
      };
    });

    return {
      items,
      summary: {
        totalCgst: items.reduce((s, i) => s + i.cgst, 0),
        totalSgst: items.reduce((s, i) => s + i.sgst, 0),
        totalIgst: items.reduce((s, i) => s + i.igst, 0),
        totalGstCollected: items.reduce((s, i) => s + i.totalGst, 0),
      },
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async getFilterOptions(companyId: string) {
    const customers = await this.prisma.customer.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true },
      take: 200,
    });
    return {
      customers,
      periods: ['monthly', 'quarterly', 'yearly', 'custom'],
      gstRates: [0, 5, 12, 18, 28],
    };
  }

  async exportReport(
    companyId: string,
    reportType: string,
    query: ReportQueryDto,
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    let rows: Record<string, any>[] = [];
    if (reportType === 'service-income') rows = (await this.getServiceIncomeReport(companyId, { ...query, limit: 1000 })).items;
    else if (reportType === 'expenses') rows = (await this.getExpenseReport(companyId, { ...query, limit: 1000 })).items;
    else if (reportType === 'payments') rows = (await this.getPaymentReport(companyId, { ...query, limit: 1000 })).items;
    else if (reportType === 'pending-payments') rows = (await this.getPendingPaymentReport(companyId, { ...query, limit: 1000 })).items;
    else if (reportType === 'gst') rows = (await this.getGstReport(companyId, { ...query, limit: 1000 })).items;
    else if (reportType === 'profit-loss') rows = [await this.getProfitLossReport(companyId, query)];

    const format = (query.format || 'CSV').toUpperCase();
    const fileName = `${reportType}-report.${format === 'PDF' ? 'pdf' : 'csv'}`;

    if (format === 'PDF') {
      const lines = [
        `${reportType.toUpperCase()} REPORT`,
        `Total Rows: ${rows.length}`,
        ...rows.slice(0, 40).map((r) => JSON.stringify(r).slice(0, 90)),
      ];
      const stream = ['BT', '/F1 10 Tf', '40 760 Td', '14 TL', ...lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`), 'ET'].join('\n');
      const pdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000500 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n570\n%%EOF`;
      return { buffer: Buffer.from(pdf, 'utf-8'), contentType: 'application/pdf', fileName };
    }

    const headers = rows.length > 0 ? Object.keys(rows[0]) : ['message'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n');
    return { buffer: Buffer.from(csv, 'utf-8'), contentType: 'text/csv; charset=utf-8', fileName };
  }
}
