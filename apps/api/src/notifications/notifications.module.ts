// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { NotificationPreferencesController } from './notification-preferences.controller.js'
import { NotificationRepo } from './notification.repo.js'
import { NotificationService } from './notification.service.js'
import { NotificationsController } from './notifications.controller.js'
import { PageNotificationRepo } from './page-notification.repo.js'
import { PageNotificationService } from './page-notification.service.js'
import { PageNotificationsController } from './page-notifications.controller.js'

@Module({
  providers: [NotificationRepo, NotificationService, PageNotificationRepo, PageNotificationService],
  controllers: [
    NotificationsController,
    NotificationPreferencesController,
    PageNotificationsController,
  ],
  exports: [NotificationService, PageNotificationService],
})
export class NotificationsModule {}
