// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { NotificationDigestRepo } from './notification-digest.repo.js'
import { NotificationDigestService } from './notification-digest.service.js'
import { NotificationPreferenceRepo } from './notification-preference.repo.js'
import { NotificationPreferenceService } from './notification-preference.service.js'
import { NotificationPreferencesController } from './notification-preferences.controller.js'
import { NotificationRepo } from './notification.repo.js'
import { NotificationService } from './notification.service.js'
import { NotificationsController } from './notifications.controller.js'
import { PageNotificationRepo } from './page-notification.repo.js'
import { PageNotificationService } from './page-notification.service.js'
import { PageNotificationsController } from './page-notifications.controller.js'
import { DomainEventsModule } from '../domain-events/domain-events.module.js'

@Module({
  imports: [DomainEventsModule],
  providers: [
    NotificationRepo,
    NotificationService,
    NotificationPreferenceRepo,
    NotificationPreferenceService,
    NotificationDigestRepo,
    NotificationDigestService,
    PageNotificationRepo,
    PageNotificationService,
  ],
  controllers: [
    NotificationsController,
    NotificationPreferencesController,
    PageNotificationsController,
  ],
  exports: [NotificationService, NotificationDigestService, PageNotificationService],
})
export class NotificationsModule {}
