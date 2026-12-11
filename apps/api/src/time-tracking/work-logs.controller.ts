// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { createWorkLogBody, estimateBody, updateWorkLogBody } from './time.schemas.js'
import type { TicketTime, WorkLogView } from './time.types.js'
import { WorkLogService } from './work-log.service.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Temps passé sur un ticket. Les sommes se lisent avec le ticket ; la liste des saisies ne montre que celles de
 * l'appelant sans `project.time.report`. Saisir demande `issue.time.log` ; l'estimation suit la modification du
 * ticket ou `issue.time.manage`, décidée par le service.
 */
@Controller('projects/:projectId/issues/:number/time')
export class WorkLogsController {
  constructor(private readonly logs: WorkLogService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  read(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<TicketTime> {
    return this.logs.read(principal, projectId, issueNumber(number))
  }

  @RequirePermission('issue.time.log', PROJECT)
  @Post('entries')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<WorkLogView> {
    return this.logs.create(
      principal,
      projectId,
      issueNumber(number),
      parseBody(createWorkLogBody, body),
    )
  }

  @RequirePermission('issue.time.log', PROJECT)
  @Patch('entries/:entryId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('entryId') entryId: string,
    @Body() body: unknown,
  ): Promise<WorkLogView> {
    return this.logs.update(
      principal,
      projectId,
      issueNumber(number),
      resourceId(entryId),
      parseBody(updateWorkLogBody, body),
    )
  }

  @RequirePermission('issue.time.log', PROJECT)
  @Delete('entries/:entryId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('entryId') entryId: string,
  ): Promise<void> {
    return this.logs.remove(principal, projectId, issueNumber(number), resourceId(entryId))
  }

  // Les droits dépendent du ticket : le service les décide, la route n'exige que la lecture.
  @RequirePermission('project.read', PROJECT)
  @Put('estimate')
  setEstimate(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<TicketTime> {
    return this.logs.setEstimate(
      principal,
      projectId,
      issueNumber(number),
      parseBody(estimateBody, body).minutes,
    )
  }
}
