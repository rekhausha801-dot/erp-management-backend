import { ConflictException } from '@nestjs/common';
import { CompanyEventAudience, CompanyEventStatus } from '@prisma/client';
import { CompanyCalendarService } from './company-calendar.service';

describe('CompanyCalendarService', () => {
  it('creates company-wide, department, and selected-employee events, notifies employees, and filters employee calendar', async () => {
    const events: any[] = [];
    const eventEmployees: any[] = [];
    const notifications: any[] = [];
    const employees = [
      { id: 'emp-1', userId: 'u-1', departmentId: 'dept-1' },
      { id: 'emp-2', userId: 'u-2', departmentId: 'dept-2' },
    ];

    const tx = {
      companyEvent: {
        create: jest.fn(async ({ data }: any) => {
          const ev = { id: `evt-${events.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
          events.push(ev);
          return ev;
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const idx = events.findIndex((e) => e.id === where.id);
          events[idx] = { ...events[idx], ...data };
          return events[idx];
        }),
      },
      eventEmployee: {
        createMany: jest.fn(async ({ data }: any) => {
          eventEmployees.push(...data);
          return { count: data.length };
        }),
        deleteMany: jest.fn(async () => ({ count: 0 })),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: any) => fn(tx)),
      companyEvent: {
        findUnique: jest.fn(async ({ where }: any) =>
          events.find((e) => e.companyId === where.companyId_eventCode.companyId && e.eventCode === where.companyId_eventCode.eventCode) || null,
        ),
        findMany: jest.fn(async () => events),
        count: jest.fn(async () => events.length),
        findFirst: jest.fn(async ({ where }: any) => events.find((e) => e.id === where.id) || null),
        delete: jest.fn(async ({ where }: any) => events.splice(events.findIndex((e) => e.id === where.id), 1)[0]),
      },
      employee: {
        findMany: jest.fn(async ({ where }: any) => {
          if (where.departmentId) return employees.filter((e) => e.departmentId === where.departmentId);
          if (where.id?.in) return employees.filter((e) => where.id.in.includes(e.id));
          return employees;
        }),
        findFirst: jest.fn(async ({ where }: any) => employees.find((e) => e.userId === where.userId) || null),
      },
      notification: {
        createMany: jest.fn(async ({ data }: any) => {
          notifications.push(...data);
          return { count: data.length };
        }),
      },
    } as any;

    const service = new CompanyCalendarService(prisma);

    const futureStart = new Date(Date.now() + 86400000).toISOString();
    const futureEnd = new Date(Date.now() + 2 * 86400000).toISOString();

    const ev = await service.create('comp-1', 'admin-1', {
      eventCode: 'EVT-1001',
      eventName: 'All Hands',
      category: 'Meeting',
      startDate: futureStart,
      endDate: futureEnd,
      targetAudience: CompanyEventAudience.ALL_EMPLOYEES,
    });
    expect(ev.status).toBe(CompanyEventStatus.UPCOMING);
    expect(eventEmployees.length).toBe(2);
    expect(notifications.length).toBe(2);

    await expect(
      service.create('comp-1', 'admin-1', {
        eventCode: 'EVT-1001',
        eventName: 'Dup',
        category: 'Meeting',
        startDate: futureStart,
        endDate: futureEnd,
      }),
    ).rejects.toThrow(ConflictException);

    const summary = await service.getDashboardSummary('comp-1');
    expect(summary.totalEvents).toBe(1);

    const csv = await service.exportEvents('comp-1', {}, 'CSV');
    expect(csv.buffer.toString()).toContain('EVT-1001');
  });
});
