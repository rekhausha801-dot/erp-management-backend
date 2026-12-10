import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationConfigStatus,
  NotificationDeliveryChannel,
  NotificationRecipientType,
} from '@prisma/client';
import { MailService } from '../common/services/mail.service';
import { PrismaService } from '../prisma/prisma.service';

export interface DispatchEventPayload {
  companyId: string;
  triggerEvent: string;
  actorUserId?: string;
  referenceType?: string;
  referenceId?: string;
  variables?: Record<string, string | number | undefined | null>;
  explicitRecipientIds?: string[];
}

@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  renderTemplate(
    template: string,
    variables: Record<string, string | number | undefined | null> = {},
  ): string {
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
      const value = variables[key];
      if (value === undefined || value === null) return '';
      return String(value).replace(/[<>]/g, '');
    });
  }

  async resolveRecipients(
    companyId: string,
    recipientType: NotificationRecipientType,
    recipientIds: string[],
    roleIds: string[],
    explicitRecipientIds?: string[],
  ): Promise<{ id: string; email: string | null; name: string }[]> {
    const targetIds = new Set<string>(explicitRecipientIds || []);

    if (recipientType === NotificationRecipientType.SPECIFIC_USER && recipientIds.length > 0) {
      recipientIds.forEach((id) => targetIds.add(id));
    }

    const roleFilter: string[] = [...roleIds];
    if (recipientType === NotificationRecipientType.COMPANY_ADMIN) roleFilter.push('ADMIN', 'COMPANY_ADMIN');
    if (recipientType === NotificationRecipientType.SUPERADMIN) roleFilter.push('SUPER_ADMIN', 'SUPERADMIN');
    if (recipientType === NotificationRecipientType.SERVICE_MANAGER) roleFilter.push('SERVICE_MANAGER');
    if (recipientType === NotificationRecipientType.SALES_MANAGER) roleFilter.push('SALES_MANAGER');
    if (recipientType === NotificationRecipientType.EMPLOYEE) roleFilter.push('EMPLOYEE', 'STAFF', 'ENGINEER');

    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        companies: {
          some: {
            companyId,
            ...(roleFilter.length > 0 ? { role: { in: roleFilter as any } } : {}),
          },
        },
        ...(targetIds.size > 0 ? { id: { in: Array.from(targetIds) } } : {}),
      },
      select: { id: true, email: true, firstName: true, lastName: true },
    });

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      name: `${u.firstName} ${u.lastName}`.trim(),
    }));
  }

  async dispatchEvent(payload: DispatchEventPayload): Promise<void> {
    const configs = await this.prisma.notificationConfiguration.findMany({
      where: {
        companyId: payload.companyId,
        triggerEvent: payload.triggerEvent,
        status: { in: [NotificationConfigStatus.ACTIVE, NotificationConfigStatus.APPROVED] },
      },
    });

    if (configs.length === 0) return;

    for (const config of configs) {
      const recipients = await this.resolveRecipients(
        payload.companyId,
        config.recipientType,
        config.recipientIds,
        config.roleIds,
        payload.explicitRecipientIds,
      );

      if (recipients.length === 0) continue;

      const renderedMessage = this.renderTemplate(config.messageTemplate, payload.variables);
      const renderedSubject = config.emailSubject
        ? this.renderTemplate(config.emailSubject, payload.variables)
        : config.name;

      const channels =
        config.deliveryChannel === NotificationDeliveryChannel.ALL
          ? [
              NotificationDeliveryChannel.IN_APP,
              NotificationDeliveryChannel.EMAIL,
              NotificationDeliveryChannel.SMS,
              NotificationDeliveryChannel.PUSH,
            ]
          : [config.deliveryChannel];

      for (const recipient of recipients) {
        for (const channel of channels) {
          await this.deliverSingle({
            companyId: payload.companyId,
            configurationId: config.id,
            actorUserId: payload.actorUserId,
            recipient,
            channel,
            subject: renderedSubject,
            message: renderedMessage,
            type: config.type,
            referenceType: payload.referenceType,
            referenceId: payload.referenceId,
          });
        }
      }
    }
  }

  private async deliverSingle(params: {
    companyId: string;
    configurationId: string;
    actorUserId?: string;
    recipient: { id: string; email: string | null; name: string };
    channel: NotificationDeliveryChannel;
    subject: string;
    message: string;
    type: string;
    referenceType?: string;
    referenceId?: string;
  }) {
    const {
      companyId,
      configurationId,
      actorUserId,
      recipient,
      channel,
      subject,
      message,
      type,
      referenceType,
      referenceId,
    } = params;

    if (channel === NotificationDeliveryChannel.IN_APP) {
      try {
        await this.prisma.notification.create({
          data: {
            companyId,
            senderId: actorUserId || null,
            recipientId: recipient.id,
            title: subject,
            message,
            type,
            referenceType: referenceType || null,
            referenceId: referenceId || null,
          },
        });
        await this.prisma.notificationDeliveryLog.create({
          data: {
            configurationId,
            companyId,
            recipientId: recipient.id,
            channel: 'IN_APP',
            status: 'SENT',
            referenceType: referenceType || null,
            referenceId: referenceId || null,
          },
        });
      } catch (err: any) {
        await this.recordDeliveryFailure(companyId, configurationId, recipient.id, 'IN_APP', err?.message || 'In-app save failed', referenceType, referenceId);
      }
      return;
    }

    if (channel === NotificationDeliveryChannel.EMAIL) {
      if (!recipient.email) {
        await this.recordDeliveryFailure(companyId, configurationId, recipient.id, 'EMAIL', 'Recipient has no email address', referenceType, referenceId);
        return;
      }
      try {
        const res = await this.mailService.sendRawEmail({
          to: recipient.email,
          subject,
          text: message,
        });
        if (res.success) {
          await this.prisma.notificationDeliveryLog.create({
            data: {
              configurationId,
              companyId,
              recipientId: recipient.id,
              channel: 'EMAIL',
              status: 'SENT',
              referenceType: referenceType || null,
              referenceId: referenceId || null,
            },
          });
        } else {
          await this.recordDeliveryFailure(companyId, configurationId, recipient.id, 'EMAIL', res.error || 'Email send failed', referenceType, referenceId);
        }
      } catch (err: any) {
        await this.recordDeliveryFailure(companyId, configurationId, recipient.id, 'EMAIL', err?.message || 'Email send failed', referenceType, referenceId);
      }
      return;
    }

    if (channel === NotificationDeliveryChannel.SMS) {
      await this.recordDeliveryFailure(companyId, configurationId, recipient.id, 'SMS', 'SMS provider not configured', referenceType, referenceId);
      return;
    }

    if (channel === NotificationDeliveryChannel.PUSH) {
      await this.recordDeliveryFailure(companyId, configurationId, recipient.id, 'PUSH', 'Push provider not configured', referenceType, referenceId);
    }
  }

  private async recordDeliveryFailure(
    companyId: string,
    configurationId: string,
    recipientId: string,
    channel: string,
    errorMessage: string,
    referenceType?: string,
    referenceId?: string,
  ) {
    this.logger.warn(`Notification delivery failed [${channel}] for ${recipientId}: ${errorMessage}`);
    await this.prisma.notificationDeliveryLog.create({
      data: {
        configurationId,
        companyId,
        recipientId,
        channel,
        status: 'FAILED',
        errorMessage,
        referenceType: referenceType || null,
        referenceId: referenceId || null,
      },
    });
    await this.prisma.notificationAuditLog.create({
      data: {
        companyId,
        configurationId,
        userId: recipientId,
        action: 'DELIVERY_FAILED',
        details: `${channel}: ${errorMessage}`,
      },
    });
  }
}
