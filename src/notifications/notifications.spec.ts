import { ConflictException, ForbiddenException } from '@nestjs/common';
import { NotificationConfigStatus, NotificationDeliveryChannel, NotificationRecipientType } from '@prisma/client';
import { NotificationConfigService } from './notification-config.service';
import { NotificationDeliveryService } from './notification-delivery.service';
import { NotificationsService } from './notifications.service';

describe('Notification Settings Backend', () => {
  const companyId = 'comp-1';
  const otherCompanyId = 'comp-2';
  const userId = 'user-1';

  const makePrismaMock = () => {
    const configs: any[] = [];
    const notifications: any[] = [];
    const deliveryLogs: any[] = [];
    const auditLogs: any[] = [];

    return {
      _configs: configs,
      _notifications: notifications,
      _deliveryLogs: deliveryLogs,
      _auditLogs: auditLogs,
      notificationConfiguration: {
        findUnique: jest.fn(async ({ where }: any) =>
          configs.find(
            (c) =>
              c.companyId === where.companyId_code.companyId &&
              c.code === where.companyId_code.code,
          ) || null,
        ),
        create: jest.fn(async ({ data }: any) => {
          const item = {
            id: `cfg-${configs.length + 1}`,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          configs.push(item);
          return item;
        }),
        findMany: jest.fn(async ({ where, skip = 0, take = 10 }: any) => {
          const filtered = configs.filter((c) => {
            if (where?.companyId && c.companyId !== where.companyId) return false;
            if (where?.status && typeof where.status === 'string' && c.status !== where.status) return false;
            if (where?.type && c.type !== where.type) return false;
            if (where?.triggerEvent && c.triggerEvent !== where.triggerEvent) return false;
            if (where?.OR) {
              const q = where.OR[0]?.code?.contains?.toLowerCase() || '';
              if (
                !c.code.toLowerCase().includes(q) &&
                !c.name.toLowerCase().includes(q)
              ) {
                return false;
              }
            }
            return true;
          });
          return filtered.slice(skip, skip + take);
        }),
        count: jest.fn(async ({ where }: any) => {
          return configs.filter((c) => {
            if (where?.companyId && c.companyId !== where.companyId) return false;
            if (where?.status?.in && !where.status.in.includes(c.status)) return false;
            if (typeof where?.status === 'string' && c.status !== where.status) return false;
            return true;
          }).length;
        }),
        findFirst: jest.fn(async ({ where }: any) =>
          configs.find((c) => c.id === where.id && c.companyId === where.companyId) || null,
        ),
        update: jest.fn(async ({ where, data }: any) => {
          const idx = configs.findIndex((c) => c.id === where.id);
          configs[idx] = { ...configs[idx], ...data, updatedAt: new Date() };
          return configs[idx];
        }),
        delete: jest.fn(async ({ where }: any) => {
          const idx = configs.findIndex((c) => c.id === where.id);
          return configs.splice(idx, 1)[0];
        }),
      },
      user: {
        findMany: jest.fn(async () => [{ id: userId, email: 'admin@erp.com', firstName: 'Admin', lastName: 'User' }]),
      },
      notification: {
        create: jest.fn(async ({ data }: any) => {
          const n = { id: `notif-${notifications.length + 1}`, isRead: false, ...data, createdAt: new Date() };
          notifications.push(n);
          return n;
        }),
        findMany: jest.fn(async () => notifications),
        count: jest.fn(async () => notifications.length),
        findFirst: jest.fn(async ({ where }: any) => notifications.find((n) => n.id === where.id) || null),
        update: jest.fn(async ({ where, data }: any) => {
          const idx = notifications.findIndex((n) => n.id === where.id);
          notifications[idx] = { ...notifications[idx], ...data };
          return notifications[idx];
        }),
        updateMany: jest.fn(async () => ({ count: notifications.length })),
      },
      notificationDeliveryLog: {
        create: jest.fn(async ({ data }: any) => {
          const log = { id: `dlog-${deliveryLogs.length + 1}`, ...data };
          deliveryLogs.push(log);
          return log;
        }),
      },
      notificationAuditLog: {
        create: jest.fn(async ({ data }: any) => {
          const log = { id: `alog-${auditLogs.length + 1}`, ...data };
          auditLogs.push(log);
          return log;
        }),
      },
    } as any;
  };

  it('covers CRUD, duplicate validation, search/filter/pagination, dashboard, approval, exports, delivery, and tenant isolation', async () => {
    const prisma = makePrismaMock();
    const mailMock = { sendRawEmail: jest.fn(async () => ({ success: false, error: 'SMTP disabled' })) } as any;
    const configService = new NotificationConfigService(prisma);
    const deliveryService = new NotificationDeliveryService(prisma, mailMock);
    const userNotifService = new NotificationsService(prisma);

    // 1. Create notification
    const created = await configService.create(companyId, userId, {
      code: 'NOT-1001',
      name: 'User Registered',
      type: 'User Activity',
      triggerEvent: 'USER_REGISTERED',
      recipientType: NotificationRecipientType.COMPANY_ADMIN,
      deliveryChannel: NotificationDeliveryChannel.IN_APP,
      messageTemplate: 'Welcome {{name}}',
    });
    expect(created.code).toBe('NOT-1001');

    // 2. Duplicate code validation
    await expect(
      configService.create(companyId, userId, {
        code: 'NOT-1001',
        name: 'Dup',
        type: 'User Activity',
        triggerEvent: 'USER_REGISTERED',
        messageTemplate: 'Dup',
      }),
    ).rejects.toThrow(ConflictException);

    // 3. Get notifications + Search + Filter + Pagination
    const list = await configService.findAll(companyId, { search: 'User', page: 1, limit: 10 });
    expect(list.items.length).toBe(1);

    // 4. Tenant isolation
    await expect(configService.findOne(otherCompanyId, created.id)).rejects.toThrow();

    // 5. Update + Activate/Deactivate
    await configService.update(companyId, created.id, userId, { name: 'User Registered V2' });
    await configService.updateStatus(companyId, created.id, userId, NotificationConfigStatus.INACTIVE);
    await configService.updateStatus(companyId, created.id, userId, NotificationConfigStatus.ACTIVE);

    // 6. Dashboard summary
    const summary = await configService.getDashboardSummary(companyId);
    expect(summary.totalNotifications).toBe(1);
    expect(summary.activeNotifications).toBe(1);

    // 7. Approval & Role permission
    await expect(configService.approve(companyId, created.id, userId, 'STAFF')).rejects.toThrow(ForbiddenException);
    const approved = await configService.approve(companyId, created.id, userId, 'ADMIN');
    expect(approved.status).toBe(NotificationConfigStatus.APPROVED);

    // 8. Excel & PDF export
    const csv = await configService.exportExcel(companyId, {});
    expect(csv.toString()).toContain('NOT-1001');
    const pdf = await configService.exportPdf(companyId, {});
    expect(pdf.toString().startsWith('%PDF-1.4')).toBe(true);

    // 9. In-App delivery & Read/Unread
    await deliveryService.dispatchEvent({
      companyId,
      triggerEvent: 'USER_REGISTERED',
      variables: { name: 'Rekha' },
    });
    expect(prisma._notifications.length).toBe(1);
    await userNotifService.markRead(companyId, userId, prisma._notifications[0].id);
    expect(prisma._notifications[0].isRead).toBe(true);

    // 10. Delivery failure handling (SMS/Email)
    await configService.update(companyId, created.id, userId, {
      deliveryChannel: NotificationDeliveryChannel.SMS,
    });
    await deliveryService.dispatchEvent({
      companyId,
      triggerEvent: 'USER_REGISTERED',
      variables: { name: 'Rekha' },
    });
    expect(prisma._deliveryLogs.some((l: any) => l.status === 'FAILED')).toBe(true);
  });
});
