// -- Imports bibliothèques --
import { Body, Controller, Delete, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { IssueStatusService } from './issue-status.service.js'
import { createStatusBody, deleteStatusQuery, updateStatusBody } from './workflow.schemas.js'
import type { IssueStatusView } from './workflow.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Statuts d'un projet : création, réglages, ordre et suppression. */
@Controller('projects/:projectId/workflow/statuses')
export class WorkflowStatusesController {
  constructor(private readonly statuses: IssueStatusService) {}

  @RequirePermission('project.workflow.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<IssueStatusView> {
    return this.statuses.create(principal, projectId, parseBody(createStatusBody, body))
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Patch(':statusId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('statusId') statusId: string,
    @Body() body: unknown,
  ): Promise<IssueStatusView> {
    return this.statuses.update(
      principal,
      projectId,
      resourceId(statusId),
      parseBody(updateStatusBody, body),
    )
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Delete(':statusId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('statusId') statusId: string,
    @Query() query: unknown,
  ): Promise<void> {
    const { moveTo } = parseBody(deleteStatusQuery, query)

    return this.statuses.delete(principal, projectId, resourceId(statusId), moveTo ?? null)
  }
}
