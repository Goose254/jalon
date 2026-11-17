// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { NotificationPreferencesController } from './notification-preferences.controller.js'
import { NotificationRepo } from './notification.repo.js'
import { NotificationService } from './notification.service.js'
import { NotificationsController } from './notifications.controller.js'

@Module({
  providers: [NotificationRepo, NotificationService],
  controllers: [NotificationsController, NotificationPreferencesController],
  exports: [NotificationService],
})
export class NotificationsModule {}
