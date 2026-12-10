import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  it('computes dashboard summary, service income, pending payments with overdue days, P&L, GST, and CSV/PDF exports', async () => {
    const pastDue = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    const prisma = {
      invoice: {
        aggregate: jest.fn(async () => ({ _sum: { subtotal: 10000, total: 11800, taxAmount: 1800, paidAmount: 5000 } })),
        findMany: jest.fn(async () => [
          {
            id: 'inv-1',
            invoiceNumber: 'INV-001',
            invoiceDate: new Date(),
            dueDate: pastDue,
            subtotal: 10000,
            taxAmount: 1800,
            total: 11800,
            paidAmount: 5000,
            status: 'PARTIAL',
            customerId: 'cust-1',
            customer: { id: 'cust-1', name: 'Acme Corp', phone: '9999999999' },
          },
        ]),
        count: jest.fn(async () => 1),
      },
      payment: {
        aggregate: jest.fn(async () => ({ _sum: { amount: 5000 } })),
        findMany: jest.fn(async () => [
          {
            id: 'pay-1',
            paymentNumber: 'PAY-001',
            paymentDate: new Date(),
            paymentMethod: 'UPI',
            amount: 5000,
            invoice: { invoiceNumber: 'INV-001', total: 11800, paidAmount: 5000, customer: { name: 'Acme Corp' } },
          },
        ]),
        count: jest.fn(async () => 1),
      },
      expense: {
        aggregate: jest.fn(async () => ({ _sum: { total: 3000 } })),
        findMany: jest.fn(async () => [{ id: 'exp-1', category: 'Travel', amount: 3000, total: 3000, expenseDate: new Date(), status: 'APPROVED' }]),
        count: jest.fn(async () => 1),
      },
      customer: {
        findMany: jest.fn(async () => [{ id: 'cust-1', name: 'Acme Corp' }]),
        count: jest.fn(async () => 1),
      },
    } as any;

    const service = new ReportsService(prisma);

    const summary = await service.getDashboardSummary('comp-1', {});
    expect(summary.totalServiceIncome).toBe(11800);
    expect(summary.totalExpenses).toBe(3000);
    expect(summary.totalPendingPayments).toBe(6800);
    expect(summary.netProfitLoss).toBe(8800);

    const pending = await service.getPendingPaymentReport('comp-1', {});
    expect(pending.items[0].outstandingAmount).toBe(6800);
    expect(pending.items[0].daysOverdue).toBeGreaterThanOrEqual(4);

    const pnl = await service.getProfitLossReport('comp-1', {});
    expect(pnl.netProfit).toBe(7000);

    const gst = await service.getGstReport('comp-1', {});
    expect(gst.summary.totalCgst).toBe(900);
    expect(gst.summary.totalSgst).toBe(900);

    const csv = await service.exportReport('comp-1', 'service-income', { format: 'CSV' });
    expect(csv.buffer.toString()).toContain('INV-001');

    const pdf = await service.exportReport('comp-1', 'gst', { format: 'PDF' });
    expect(pdf.buffer.toString().startsWith('%PDF-1.4')).toBe(true);
  });
});
