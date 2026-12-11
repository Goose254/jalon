// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { IssueHistoryService } from './issue-history.service.js'
import type { HistoryPage } from './issue-history.service.js'
import { issueNumber } from './issue-params.js'
import { IssueTransitionService } from './issue-transition.service.js'
import type { AvailableTransition } from './issue-transition.service.js'
import { IssueViewerService } from './issue-viewer.service.js'
import { historyQuery, transitionBody } from './issue.schemas.js'
import type { IssueView } from './issue.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Changements de statut d'un ticket et historique de ses changements. */
@Controller('projects/:projectId/issues/:number')
export class IssueTransitionsController {
  constructor(
    private readonly transitions: IssueTransitionService,
    private readonly history: IssueHistoryService,
    private readonly viewer: IssueViewerService,
  ) {}

  @RequirePermission('project.read', PROJECT)
  @Get('transitions')
  async available(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<{ transitions: AvailableTransition[] }> {
    return {
      transitions: await this.transitions.available(principal, projectId, issueNumber(number)),
    }
  }

  @RequirePermission('issue.transition', PROJECT)
  @Post('transitions')
  @HttpCode(200)
  async perform(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    const moved = await this.transitions.perform(
      principal,
      projectId,
      issueNumber(number),
      parseBody(transitionBody, body),
    )

    return this.viewer.mark(principal.userId, moved)
  }

  @RequirePermission('project.read', PROJECT)
  @Get('history')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Query() query: unknown,
  ): Promise<HistoryPage> {
    const { cursor, limit } = parseBody(historyQuery, query)

    return this.history.list(principal, projectId, issueNumber(number), cursor, limit)
  }
}
