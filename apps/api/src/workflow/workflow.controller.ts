// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Put } from '@nestjs/common'

// -- Imports internes --
import { IssueStatusService } from './issue-status.service.js'
import { autoArchiveBody, wipBlockingBody } from './workflow.schemas.js'
import { WorkflowService } from './workflow.service.js'
import type { WorkflowView } from './workflow.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Le workflow d'un projet en lecture : types, statuts et transitions. */
@Controller('projects/:projectId/workflow')
export class WorkflowController {
  constructor(
    private readonly workflow: WorkflowService,
    private readonly statuses: IssueStatusService,
  ) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  get(@Param('projectId') projectId: string): Promise<WorkflowView> {
    return this.workflow.get(projectId)
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Put('wip-blocking')
  @HttpCode(204)
  setWipBlocking(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<void> {
    return this.statuses.setWipBlocking(
      principal,
      projectId,
      parseBody(wipBlockingBody, body).blocking,
    )
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Put('auto-archive')
  @HttpCode(204)
  setAutoArchive(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<void> {
    return this.statuses.setAutoArchive(principal, projectId, parseBody(autoArchiveBody, body).days)
  }
}
