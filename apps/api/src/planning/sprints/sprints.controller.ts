// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import {
  completeSprintBody,
  createSprintBody,
  sprintIssuesBody,
  sprintOrderBody,
  sprintsEnabledBody,
  startSprintBody,
  updateSprintBody,
} from './sprint.schemas.js'
import { SprintService } from './sprint.service.js'
import type { SprintReport, SprintView } from './sprint.types.js'
import { resourceId } from '../../admin/admin-params.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

type SprintList = { enabled: boolean; sprints: SprintView[] }

/** Les sprints d'un projet : planification, démarrage, clôture et rapport. */
@Controller('projects/:projectId/sprints')
export class SprintsController {
  constructor(private readonly sprints: SprintService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  list(@Param('projectId') projectId: string): Promise<SprintList> {
    return this.sprints.list(projectId)
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<SprintView> {
    return this.sprints.create(principal, projectId, parseBody(createSprintBody, body))
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Put('enabled')
  setEnabled(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<{ enabled: boolean }> {
    return this.sprints.setEnabled(
      principal,
      projectId,
      parseBody(sprintsEnabledBody, body).enabled,
    )
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Put('order')
  reorder(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<{ sprints: SprintView[] }> {
    return this.sprints.reorder(principal, projectId, parseBody(sprintOrderBody, body).ids)
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Patch(':sprintId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body() body: unknown,
  ): Promise<SprintView> {
    return this.sprints.update(
      principal,
      projectId,
      resourceId(sprintId),
      parseBody(updateSprintBody, body),
    )
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Delete(':sprintId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
  ): Promise<void> {
    return this.sprints.remove(principal, projectId, resourceId(sprintId))
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Post(':sprintId/issues')
  @HttpCode(200)
  addIssues(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body() body: unknown,
  ): Promise<SprintView> {
    return this.sprints.addIssues(
      principal,
      projectId,
      resourceId(sprintId),
      parseBody(sprintIssuesBody, body).issueIds,
    )
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Post(':sprintId/issues/remove')
  @HttpCode(200)
  removeIssues(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body() body: unknown,
  ): Promise<SprintView> {
    return this.sprints.removeIssues(
      principal,
      projectId,
      resourceId(sprintId),
      parseBody(sprintIssuesBody, body).issueIds,
    )
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Post(':sprintId/start')
  @HttpCode(200)
  start(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body() body: unknown,
  ): Promise<SprintView> {
    return this.sprints.start(
      principal,
      projectId,
      resourceId(sprintId),
      parseBody(startSprintBody, body),
    )
  }

  @RequirePermission('sprint.manage', PROJECT)
  @Post(':sprintId/complete')
  @HttpCode(200)
  complete(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body() body: unknown,
  ): Promise<SprintView> {
    return this.sprints.complete(
      principal,
      projectId,
      resourceId(sprintId),
      parseBody(completeSprintBody, body),
    )
  }

  @RequirePermission('project.read', PROJECT)
  @Get(':sprintId/report')
  report(
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
  ): Promise<SprintReport> {
    return this.sprints.report(projectId, resourceId(sprintId))
  }
}
