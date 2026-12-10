import { Global, Module } from '@nestjs/common';
import { MailService } from '../common/services/mail.service';
import { NotificationConfigService } from './notification-config.service';
import { NotificationDeliveryService } from './notification-delivery.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { UserNotificationsController } from './user-notifications.controller';

@Global()
@Module({
  controllers: [NotificationsController, UserNotificationsController],
  providers: [
    NotificationsService,
    NotificationConfigService,
    NotificationDeliveryService,
    MailService,
  ],
  exports: [
    NotificationsService,
    NotificationConfigService,
    NotificationDeliveryService,
  ],
})
export class NotificationsModule {}
