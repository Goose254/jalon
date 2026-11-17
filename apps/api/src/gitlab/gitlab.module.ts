// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { ActionsController } from './actions/actions.controller.js'
import { ActionsRepo } from './actions/actions.repo.js'
import { ActionsService } from './actions/actions.service.js'
import { AutomationRunner } from './automations/automation-runner.service.js'
import { AutomationRepo } from './automations/automation.repo.js'
import { AutomationService } from './automations/automation.service.js'
import { AutomationsController } from './automations/automations.controller.js'
import { ConnectionRepo } from './connections/connection.repo.js'
import { ConnectionService } from './connections/connection.service.js'
import { ConnectionsController } from './connections/connections.controller.js'
import { GITLAB_REQUESTER_OPTIONS, GitlabClients } from './connections/gitlab-clients.service.js'
import { DevelopmentReadRepo } from './development/development-read.repo.js'
import { DevelopmentWriteRepo } from './development/development-write.repo.js'
import { DevelopmentController } from './development/development.controller.js'
import { DevelopmentService } from './development/development.service.js'
import { EventDispatcher } from './events/event-dispatcher.service.js'
import { MergeRequestHandler } from './events/merge-request.handler.js'
import { PipelineHandler } from './events/pipeline.handler.js'
import { PushHandler } from './events/push.handler.js'
import { ReleaseHandler } from './events/release.handler.js'
import { HookReceiverController } from './hooks/hook-receiver.controller.js'
import { HookReceiverService } from './hooks/hook-receiver.service.js'
import { LinkRepo } from './links/link.repo.js'
import { LinkService } from './links/link.service.js'
import { LinksController } from './links/links.controller.js'
import { DeadEventsController } from './queue/dead-events.controller.js'
import { EventWorker } from './queue/event-worker.service.js'
import { EventRepo } from './queue/event.repo.js'
import { ReconcileController } from './reconcile/reconcile.controller.js'
import { ReconcileService } from './reconcile/reconcile.service.js'
import { ReleaseSyncRepo } from './release/release-sync.repo.js'
import { ReleaseSyncService } from './release/release-sync.service.js'
import { IssuesModule } from '../issues/issues.module.js'
import { PlanningModule } from '../planning/planning.module.js'

/** Lien avec GitLab : connexions, liens de projets, récepteur de webhooks et file, développement des tickets, règles. */
@Module({
  imports: [IssuesModule, PlanningModule],
  providers: [
    ConnectionRepo,
    ConnectionService,
    GitlabClients,
    { provide: GITLAB_REQUESTER_OPTIONS, useValue: {} },
    LinkRepo,
    LinkService,
    EventRepo,
    EventWorker,
    HookReceiverService,
    DevelopmentReadRepo,
    DevelopmentWriteRepo,
    DevelopmentService,
    PushHandler,
    PipelineHandler,
    MergeRequestHandler,
    ReleaseHandler,
    EventDispatcher,
    AutomationRepo,
    AutomationService,
    AutomationRunner,
    ActionsRepo,
    ActionsService,
    ReleaseSyncRepo,
    ReleaseSyncService,
    ReconcileService,
  ],
  controllers: [
    ConnectionsController,
    LinksController,
    HookReceiverController,
    DeadEventsController,
    DevelopmentController,
    ActionsController,
    AutomationsController,
    ReconcileController,
  ],
  exports: [EventWorker, EventDispatcher, ReconcileService],
})
export class GitlabModule {}
