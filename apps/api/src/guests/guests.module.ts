// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { GuestAccountRepo } from './guest-account.repo.js'
import { GuestAdminController } from './guest-admin.controller.js'
import { GuestAdminService } from './guest-admin.service.js'
import { GuestCommentReadRepo } from './guest-comment-read.repo.js'
import { GuestCoreModule } from './guest-core.module.js'
import { GuestEnrolmentService } from './guest-enrolment.service.js'
import { GuestReadRepo } from './guest-read.repo.js'
import { ProjectGuestsController, SpaceGuestsController } from './guest-scope.controller.js'
import { GuestScopeService } from './guest-scope.service.js'
import { GuestShareService } from './guest-share.service.js'
import { IssueGuestSharesController, PageGuestSharesController } from './guest-shares.controller.js'
import { GuestSurfaceController } from './guest-surface.controller.js'
import { GuestSurfaceService } from './guest-surface.service.js'
import { AttachmentStorageModule } from '../attachments/attachment-storage.module.js'
import { CommentsModule } from '../comments/comments.module.js'
import { IssuesModule } from '../issues/issues.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'

/** L'accès invité : la surface des invités, leur gestion par les membres et par l'administration de l'instance. */
@Module({
  imports: [
    GuestCoreModule,
    CommentsModule,
    IssuesModule,
    NotificationsModule,
    AttachmentStorageModule,
  ],
  providers: [
    GuestAccountRepo,
    GuestReadRepo,
    GuestCommentReadRepo,
    GuestSurfaceService,
    GuestShareService,
    GuestScopeService,
    GuestAdminService,
    GuestEnrolmentService,
  ],
  controllers: [
    GuestSurfaceController,
    ProjectGuestsController,
    SpaceGuestsController,
    IssueGuestSharesController,
    PageGuestSharesController,
    GuestAdminController,
  ],
})
export class GuestsModule {}
