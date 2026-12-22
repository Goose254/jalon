// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { MaintenancePurgeRepo } from './maintenance-purge.repo.js'
import { MaintenanceRunRepo } from './maintenance-run.repo.js'
import { MaintenanceRunner } from './maintenance-runner.service.js'
import { MaintenanceTasks } from './maintenance-tasks.service.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { AutomationCoreModule } from '../automation/automation-core.module.js'
import { InboundMailCoreModule } from '../inbound-mail/inbound-mail-core.module.js'
import { IssueArchiveRepo } from '../issues/issue-archive.repo.js'
import { IssueAutoArchiveService } from '../issues/issue-auto-archive.service.js'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { RecurrenceCoreModule } from '../recurrences/recurrence-core.module.js'

/** Les tâches et leur exécution, sans boucle : ce que la ligne de commande charge. */
@Module({
  imports: [
    AttachmentStorageModule,
    NotificationsModule,
    AutomationCoreModule,
    InboundMailCoreModule,
    RecurrenceCoreModule,
  ],
  providers: [
    MaintenancePurgeRepo,
    MaintenanceRunRepo,
    MaintenanceTasks,
    MaintenanceRunner,
    IssueArchiveRepo,
    IssueAutoArchiveService,
  ],
  exports: [MaintenanceRunner],
})
export class MaintenanceCoreModule {}
