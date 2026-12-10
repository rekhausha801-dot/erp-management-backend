import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationConfigStatus,
  NotificationRecipientType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateNotificationConfigDto,
  QueryNotificationConfigDto,
  UpdateNotificationConfigDto,
} from './dto/notification-config.dto';

const APPROVER_ROLES = new Set(['SUPER_ADMIN', 'SUPERADMIN', 'ADMIN', 'COMPANY_ADMIN']);

@Injectable()
export class NotificationConfigService {
  constructor(private readonly prisma: PrismaService) {}

  private async validateRecipients(
    companyId: string,
    recipientType?: NotificationRecipientType,
    recipientIds?: string[],
  ) {
    if (
      recipientType === NotificationRecipientType.SPECIFIC_USER &&
      recipientIds &&
      recipientIds.length > 0
    ) {
      const users = await this.prisma.user.findMany({
        where: {
          id: { in: recipientIds },
          companies: { some: { companyId } },
        },
        select: { id: true },
      });
      if (users.length !== recipientIds.length) {
        throw new BadRequestException(
          'One or more recipient IDs do not belong to the authenticated company.',
        );
      }
    }
  }

  private async logAudit(
    companyId: string,
    userId: string,
    action: string,
    configurationId?: string,
    details?: string,
  ) {
    await this.prisma.notificationAuditLog.create({
      data: {
        companyId,
        configurationId: configurationId || null,
        userId,
        action,
        details: details || null,
      },
    });
  }

  async create(companyId: string, userId: string, dto: CreateNotificationConfigDto) {
    const existing = await this.prisma.notificationConfiguration.findUnique({
      where: { companyId_code: { companyId, code: dto.code } },
    });
    if (existing) {
      throw new ConflictException(`Notification code "${dto.code}" already exists.`);
    }

    await this.validateRecipients(companyId, dto.recipientType, dto.recipientIds);

    const created = await this.prisma.notificationConfiguration.create({
      data: {
        companyId,
        code: dto.code.trim(),
        name: dto.name.trim(),
        type: dto.type,
        description: dto.description?.trim() || null,
        triggerEvent: dto.triggerEvent,
        recipientType: dto.recipientType ?? NotificationRecipientType.ROLE_BASED,
        recipientIds: dto.recipientIds ?? [],
        roleIds: dto.roleIds ?? [],
        deliveryChannel: dto.deliveryChannel,
        emailSubject: dto.emailSubject?.trim() || null,
        messageTemplate: dto.messageTemplate,
        status: dto.status ?? NotificationConfigStatus.ACTIVE,
        createdBy: userId,
        updatedBy: userId,
      },
    });

    await this.logAudit(companyId, userId, 'NOTIFICATION_CREATED', created.id, created.code);
    return created;
  }

  private buildWhere(
    companyId: string,
    query: QueryNotificationConfigDto,
  ): Prisma.NotificationConfigurationWhereInput {
    const where: Prisma.NotificationConfigurationWhereInput = { companyId };

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { code: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
        { triggerEvent: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
      ];
    }
    if (query.notificationType) where.type = query.notificationType;
    if (query.status) where.status = query.status;
    if (query.triggerEvent) where.triggerEvent = query.triggerEvent;
    if (query.deliveryChannel) where.deliveryChannel = query.deliveryChannel;
    if (query.updatedBy) where.updatedBy = query.updatedBy;
    if (query.createdFrom || query.createdTo) {
      where.createdAt = {
        ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}),
        ...(query.createdTo ? { lte: new Date(query.createdTo) } : {}),
      };
    }
    return where;
  }

  async findAll(companyId: string, query: QueryNotificationConfigDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const where = this.buildWhere(companyId, query);

    const allowedSortFields = new Set([
      'code',
      'name',
      'type',
      'status',
      'triggerEvent',
      'createdAt',
      'updatedAt',
    ]);
    const sortBy = allowedSortFields.has(query.sortBy || '') ? query.sortBy! : 'updatedAt';
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.prisma.notificationConfiguration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.notificationConfiguration.count({ where }),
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

  async findOne(companyId: string, id: string) {
    const item = await this.prisma.notificationConfiguration.findFirst({
      where: { id, companyId },
      include: {
        recipients: true,
        deliveryLogs: { orderBy: { sentAt: 'desc' }, take: 20 },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!item) {
      throw new NotFoundException('Notification configuration not found.');
    }
    return item;
  }

  async update(
    companyId: string,
    id: string,
    userId: string,
    dto: UpdateNotificationConfigDto,
  ) {
    const existing = await this.findOne(companyId, id);

    if (dto.code && dto.code !== existing.code) {
      const dup = await this.prisma.notificationConfiguration.findUnique({
        where: { companyId_code: { companyId, code: dto.code } },
      });
      if (dup) {
        throw new ConflictException(`Notification code "${dto.code}" already exists.`);
      }
    }

    await this.validateRecipients(companyId, dto.recipientType, dto.recipientIds);

    const updated = await this.prisma.notificationConfiguration.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.triggerEvent !== undefined ? { triggerEvent: dto.triggerEvent } : {}),
        ...(dto.recipientType !== undefined ? { recipientType: dto.recipientType } : {}),
        ...(dto.recipientIds !== undefined ? { recipientIds: dto.recipientIds } : {}),
        ...(dto.roleIds !== undefined ? { roleIds: dto.roleIds } : {}),
        ...(dto.deliveryChannel !== undefined ? { deliveryChannel: dto.deliveryChannel } : {}),
        ...(dto.emailSubject !== undefined ? { emailSubject: dto.emailSubject } : {}),
        ...(dto.messageTemplate !== undefined ? { messageTemplate: dto.messageTemplate } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        updatedBy: userId,
      },
    });

    await this.logAudit(companyId, userId, 'NOTIFICATION_UPDATED', id, updated.code);
    return updated;
  }

  async updateStatus(
    companyId: string,
    id: string,
    userId: string,
    status: NotificationConfigStatus,
  ) {
    await this.findOne(companyId, id);
    const updated = await this.prisma.notificationConfiguration.update({
      where: { id },
      data: { status, updatedBy: userId },
    });

    const action =
      status === NotificationConfigStatus.ACTIVE
        ? 'NOTIFICATION_ACTIVATED'
        : status === NotificationConfigStatus.INACTIVE
        ? 'NOTIFICATION_DEACTIVATED'
        : `NOTIFICATION_STATUS_${status}`;
    await this.logAudit(companyId, userId, action, id, updated.code);
    return updated;
  }

  async approve(companyId: string, id: string, userId: string, userRole: string) {
    if (!APPROVER_ROLES.has((userRole || '').toUpperCase())) {
      throw new ForbiddenException('You are not authorized to approve notifications.');
    }
    await this.findOne(companyId, id);
    const updated = await this.prisma.notificationConfiguration.update({
      where: { id },
      data: {
        status: NotificationConfigStatus.APPROVED,
        approvedBy: userId,
        approvedAt: new Date(),
        rejectedBy: null,
        rejectedAt: null,
        rejectionReason: null,
        updatedBy: userId,
      },
    });
    await this.logAudit(companyId, userId, 'NOTIFICATION_APPROVED', id, updated.code);
    return updated;
  }

  async reject(
    companyId: string,
    id: string,
    userId: string,
    userRole: string,
    reason: string,
  ) {
    if (!APPROVER_ROLES.has((userRole || '').toUpperCase())) {
      throw new ForbiddenException('You are not authorized to reject notifications.');
    }
    await this.findOne(companyId, id);
    const updated = await this.prisma.notificationConfiguration.update({
      where: { id },
      data: {
        status: NotificationConfigStatus.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason,
        updatedBy: userId,
      },
    });
    await this.logAudit(companyId, userId, 'NOTIFICATION_REJECTED', id, reason);
    return updated;
  }

  async remove(companyId: string, id: string, userId: string) {
    const existing = await this.findOne(companyId, id);
    await this.logAudit(companyId, userId, 'NOTIFICATION_DELETED', id, existing.code);
    await this.prisma.notificationConfiguration.delete({ where: { id } });
    return { deleted: true, id };
  }

  async getDashboardSummary(companyId: string) {
    const [total, active, pendingApprovals, inactive] = await Promise.all([
      this.prisma.notificationConfiguration.count({ where: { companyId } }),
      this.prisma.notificationConfiguration.count({
        where: {
          companyId,
          status: { in: [NotificationConfigStatus.ACTIVE, NotificationConfigStatus.APPROVED] },
        },
      }),
      this.prisma.notificationConfiguration.count({
        where: { companyId, status: NotificationConfigStatus.PENDING_APPROVAL },
      }),
      this.prisma.notificationConfiguration.count({
        where: {
          companyId,
          status: { in: [NotificationConfigStatus.INACTIVE, NotificationConfigStatus.REJECTED] },
        },
      }),
    ]);

    const startOfCurrentMonth = new Date();
    startOfCurrentMonth.setDate(1);
    startOfCurrentMonth.setHours(0, 0, 0, 0);

    const previousMonthCount = await this.prisma.notificationConfiguration.count({
      where: { companyId, createdAt: { lt: startOfCurrentMonth } },
    });

    const totalChangePercent =
      previousMonthCount > 0
        ? Number((((total - previousMonthCount) / previousMonthCount) * 100).toFixed(1))
        : null;

    return {
      totalNotifications: total,
      activeNotifications: active,
      pendingApprovals,
      inactiveNotifications: inactive,
      totalChangePercent,
    };
  }

  async exportExcel(companyId: string, query: QueryNotificationConfigDto): Promise<Buffer> {
    const where = this.buildWhere(companyId, query);
    const rows = await this.prisma.notificationConfiguration.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    const header = [
      'Notification Code',
      'Notification Name',
      'Notification Type',
      'Status',
      'Trigger Event',
      'Updated By',
      'Updated Date',
    ].join(',');

    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;

    const lines = rows.map((r) =>
      [
        escapeCsv(r.code),
        escapeCsv(r.name),
        escapeCsv(r.type),
        escapeCsv(r.status),
        escapeCsv(r.triggerEvent),
        escapeCsv(r.updatedBy),
        escapeCsv(r.updatedAt.toISOString().split('T')[0]),
      ].join(','),
    );

    return Buffer.from([header, ...lines].join('\r\n'), 'utf-8');
  }

  async exportPdf(companyId: string, query: QueryNotificationConfigDto): Promise<Buffer> {
    const where = this.buildWhere(companyId, query);
    const rows = await this.prisma.notificationConfiguration.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    const textLines = [
      'Notification Configurations Report',
      `Generated: ${new Date().toISOString()}`,
      `Total Records: ${rows.length}`,
      '------------------------------------------------------------',
      ...rows.map(
        (r) =>
          `${r.code} | ${r.name} | ${r.type} | ${r.status} | ${r.triggerEvent} | ${r.updatedAt
            .toISOString()
            .split('T')[0]}`,
      ),
    ];

    const streamContent = [
      'BT',
      '/F1 10 Tf',
      '40 760 Td',
      '14 TL',
      ...textLines.map((line) => `(${line.replace(/[()\\]/g, '\\$&')}) Tj T*`),
      'ET',
    ].join('\n');

    const pdf = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
      `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf-8')} >> stream\n${streamContent}\nendstream endobj`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'xref',
      '0 6',
      '0000000000 65535 f ',
      '0000000009 00000 n ',
      '0000000058 00000 n ',
      '0000000115 00000 n ',
      '0000000241 00000 n ',
      '0000000500 00000 n ',
      'trailer << /Size 6 /Root 1 0 R >>',
      'startxref',
      '570',
      '%%EOF',
    ].join('\n');

    return Buffer.from(pdf, 'utf-8');
  }
}
