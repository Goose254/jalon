// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { MaintenancePurgeRepo } from './maintenance-purge.repo.js'
import { MaintenanceRunRepo } from './maintenance-run.repo.js'
import { MaintenanceRunner } from './maintenance-runner.service.js'
import { MaintenanceTasks } from './maintenance-tasks.service.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'

/** Les tâches et leur exécution, sans boucle : ce que la ligne de commande charge. */
@Module({
  imports: [AttachmentStorageModule, NotificationsModule],
  providers: [MaintenancePurgeRepo, MaintenanceRunRepo, MaintenanceTasks, MaintenanceRunner],
  exports: [MaintenanceRunner],
})
export class MaintenanceCoreModule {}
