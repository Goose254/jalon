// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import {
  createRecurrenceBody,
  recurrenceEnabledBody,
  updateRecurrenceBody,
} from './recurrence.schemas.js'
import { RecurrenceService } from './recurrence.service.js'
import type { RecurrenceRunView, RecurrenceView } from './recurrence.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Tickets récurrents d'un projet et leur journal : lecture comme écriture sous `project.recurrence.manage`. Ni l'API
 * publique ni le serveur MCP ne les exposent.
 */
@Controller('projects/:projectId/recurrences')
export class RecurrencesController {
  constructor(private readonly recurrences: RecurrenceService) {}

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Get()
  async list(@Param('projectId') projectId: string): Promise<{ recurrences: RecurrenceView[] }> {
    return { recurrences: await this.recurrences.list(projectId) }
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Get(':recurrenceId')
  get(
    @Param('projectId') projectId: string,
    @Param('recurrenceId') recurrenceId: string,
  ): Promise<RecurrenceView> {
    return this.recurrences.get(projectId, resourceId(recurrenceId))
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Get(':recurrenceId/runs')
  async runs(
    @Param('projectId') projectId: string,
    @Param('recurrenceId') recurrenceId: string,
  ): Promise<{ runs: RecurrenceRunView[] }> {
    return { runs: await this.recurrences.runs(projectId, resourceId(recurrenceId)) }
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<RecurrenceView> {
    return this.recurrences.create(principal, projectId, parseBody(createRecurrenceBody, body))
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Patch(':recurrenceId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('recurrenceId') recurrenceId: string,
    @Body() body: unknown,
  ): Promise<RecurrenceView> {
    return this.recurrences.update(
      principal,
      projectId,
      resourceId(recurrenceId),
      parseBody(updateRecurrenceBody, body),
    )
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Put(':recurrenceId/enabled')
  setEnabled(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('recurrenceId') recurrenceId: string,
    @Body() body: unknown,
  ): Promise<RecurrenceView> {
    const { enabled } = parseBody(recurrenceEnabledBody, body)

    return this.recurrences.setEnabled(principal, projectId, resourceId(recurrenceId), enabled)
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Post(':recurrenceId/run')
  runNow(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('recurrenceId') recurrenceId: string,
  ): Promise<{ issue: { key: string; number: number } }> {
    return this.recurrences.runNow(principal, projectId, resourceId(recurrenceId))
  }

  @RequirePermission('project.recurrence.manage', PROJECT)
  @Delete(':recurrenceId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('recurrenceId') recurrenceId: string,
  ): Promise<void> {
    return this.recurrences.remove(principal, projectId, resourceId(recurrenceId))
  }
}
