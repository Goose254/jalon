// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { BacklogController } from './backlog/backlog.controller.js'
import { BacklogRepo } from './backlog/backlog.repo.js'
import { BacklogService } from './backlog/backlog.service.js'
import { BoardMoveRepo } from './board/board-move.repo.js'
import { BoardController } from './board/board.controller.js'
import { BoardRepo } from './board/board.repo.js'
import { BoardService } from './board/board.service.js'
import { EpicRepo } from './epics/epic.repo.js'
import { EpicsController } from './epics/epics.controller.js'
import { RoadmapService } from './epics/roadmap.service.js'
import { RankWriteRepo } from './rank/rank-write.repo.js'
import { RankController } from './rank/rank.controller.js'
import { RankService } from './rank/rank.service.js'
import { SprintLifecycleRepo } from './sprints/sprint-lifecycle.repo.js'
import { SprintMembersRepo } from './sprints/sprint-members.repo.js'
import { SprintReportRepo } from './sprints/sprint-report.repo.js'
import { SprintRepo } from './sprints/sprint.repo.js'
import { SprintService } from './sprints/sprint.service.js'
import { SprintsController } from './sprints/sprints.controller.js'
import { VersionIssuesRepo } from './versions/version-issues.repo.js'
import { VersionReleaseHooks } from './versions/version-release.hooks.js'
import { VersionRepo } from './versions/version.repo.js'
import { VersionService } from './versions/version.service.js'
import { VersionsController } from './versions/versions.controller.js'
import { IssuesModule } from '../issues/issues.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'

/** Planification : classement, backlog, sprints, tableau, versions, epics et feuille de route. */
@Module({
  imports: [IssuesModule, NotificationsModule],
  providers: [
    RankWriteRepo,
    RankService,
    BacklogRepo,
    BacklogService,
    BoardRepo,
    BoardMoveRepo,
    BoardService,
    SprintRepo,
    SprintLifecycleRepo,
    SprintMembersRepo,
    SprintReportRepo,
    SprintService,
    VersionRepo,
    VersionIssuesRepo,
    VersionService,
    VersionReleaseHooks,
    EpicRepo,
    RoadmapService,
  ],
  controllers: [
    RankController,
    BacklogController,
    BoardController,
    SprintsController,
    VersionsController,
    EpicsController,
  ],
  // Le lien GitLab livre les versions et écoute leur livraison.
  exports: [VersionRepo, VersionReleaseHooks, VersionService, SprintService],
})
export class PlanningModule {}
