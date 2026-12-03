// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { IssueArchiveController } from './issue-archive.controller.js'
import { IssueArchiveRepo } from './issue-archive.repo.js'
import { IssueArchiveService } from './issue-archive.service.js'
import { IssueHistoryService } from './issue-history.service.js'
import { IssueKeyController } from './issue-key.controller.js'
import { IssueKeyService } from './issue-key.service.js'
import { IssueListController } from './issue-list.controller.js'
import { PlanningRefsRepo } from './issue-planning-refs.repo.js'
import { IssueRedirectRepo } from './issue-redirect.repo.js'
import { IssueRefsService } from './issue-refs.service.js'
import { IssueRemoveRepo } from './issue-remove.repo.js'
import { IssueSubtaskService } from './issue-subtask.service.js'
import { IssueTransitionService } from './issue-transition.service.js'
import { IssueTransitionsController } from './issue-transitions.controller.js'
import { IssueUpdateService } from './issue-update.service.js'
import { IssueViewerService } from './issue-viewer.service.js'
import { IssueWriteRepo } from './issue-write.repo.js'
import { IssueRepo } from './issue.repo.js'
import { IssueService } from './issue.service.js'
import { IssuesController } from './issues.controller.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { FieldsModule } from '../fields/fields.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { ProjectsModule } from '../projects/projects.module.js'
import { WorkflowModule } from '../workflow/workflow.module.js'

@Module({
  imports: [
    ProjectsModule,
    WorkflowModule,
    FieldsModule,
    AttachmentStorageModule,
    NotificationsModule,
  ],
  providers: [
    IssueRepo,
    IssueRedirectRepo,
    IssueWriteRepo,
    IssueRemoveRepo,
    IssueArchiveRepo,
    IssueArchiveService,
    PlanningRefsRepo,
    IssueRefsService,
    IssueService,
    IssueUpdateService,
    IssueTransitionService,
    IssueSubtaskService,
    IssueHistoryService,
    IssueKeyService,
    IssueViewerService,
  ],
  controllers: [
    IssuesController,
    IssueListController,
    IssueTransitionsController,
    IssueKeyController,
    IssueArchiveController,
  ],
  // Les modules des commentaires, pièces jointes, liens et observateurs s'appuient sur ces services.
  exports: [
    IssueRepo,
    IssueRedirectRepo,
    IssueWriteRepo,
    IssueRefsService,
    IssueKeyService,
    IssueTransitionService,
    IssueSubtaskService,
    IssueViewerService,
    IssueService,
    IssueUpdateService,
    IssueArchiveService,
    IssueArchiveRepo,
  ],
})
export class IssuesModule {}
