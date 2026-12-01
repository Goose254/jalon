// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { IssueStatusRepo } from './issue-status.repo.js'
import { IssueStatusService } from './issue-status.service.js'
import { IssueTypeRepo } from './issue-type.repo.js'
import { IssueTypeService } from './issue-type.service.js'
import { TransitionRepo } from './transition.repo.js'
import { TransitionService } from './transition.service.js'
import { WorkflowStatusesController } from './workflow-statuses.controller.js'
import { WorkflowTransitionsController } from './workflow-transitions.controller.js'
import { WorkflowTypesController } from './workflow-types.controller.js'
import { WorkflowController } from './workflow.controller.js'
import { WorkflowService } from './workflow.service.js'

@Module({
  providers: [
    IssueTypeRepo,
    IssueStatusRepo,
    TransitionRepo,
    WorkflowService,
    IssueTypeService,
    IssueStatusService,
    TransitionService,
  ],
  controllers: [
    WorkflowController,
    WorkflowTypesController,
    WorkflowStatusesController,
    WorkflowTransitionsController,
  ],
  exports: [IssueTypeRepo, IssueStatusRepo, TransitionRepo, WorkflowService],
})
export class WorkflowModule {}
