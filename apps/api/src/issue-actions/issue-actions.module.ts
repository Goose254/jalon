// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { ArchiveDoneService } from './bulk/archive-done.service.js'
import { BulkController } from './bulk/bulk.controller.js'
import { IssueBulkService } from './bulk/issue-bulk.service.js'
import { CloneController } from './clone/clone.controller.js'
import { IssueCloneService } from './clone/issue-clone.service.js'
import { ExportController } from './export/export.controller.js'
import { IssueExportService } from './export/issue-export.service.js'
import { IssueMoveRepo } from './move/issue-move.repo.js'
import { IssueMoveService } from './move/issue-move.service.js'
import { MoveTargetRepo } from './move/move-target.repo.js'
import { MoveController } from './move/move.controller.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { AttachmentsModule } from '../attachments/attachments.module.js'
import { FieldsModule } from '../fields/fields.module.js'
import { IssuesModule } from '../issues/issues.module.js'
import { LinksModule } from '../links/links.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { ProjectsModule } from '../projects/projects.module.js'
import { WatchersModule } from '../watchers/watchers.module.js'

/** Les actions des tickets qui en touchent plusieurs ou les copient : copie, déplacement, action en lot et export. */
@Module({
  imports: [
    IssuesModule,
    LinksModule,
    AttachmentsModule,
    AttachmentStorageModule,
    WatchersModule,
    NotificationsModule,
    FieldsModule,
    ProjectsModule,
  ],
  providers: [
    IssueCloneService,
    IssueMoveService,
    IssueMoveRepo,
    MoveTargetRepo,
    IssueBulkService,
    ArchiveDoneService,
    IssueExportService,
  ],
  exports: [IssueBulkService],
  controllers: [BulkController, CloneController, MoveController, ExportController],
})
export class IssueActionsModule {}
