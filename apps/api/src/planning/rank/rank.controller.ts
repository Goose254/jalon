// -- Imports bibliothèques --
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { rankIssueBody } from './rank.schemas.js'
import { RankService } from './rank.service.js'
import { parseBody } from '../../auth/request-context.js'
import type { IssueView } from '../../issues/issue.types.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Classer un ticket : le placer avant ou après un autre, ou en haut ou en bas du projet. */
@Controller('projects/:projectId/issues/rank')
export class RankController {
  constructor(private readonly ranks: RankService) {}

  @RequirePermission('issue.edit.any', PROJECT)
  @Post()
  @HttpCode(200)
  rank(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    return this.ranks.rank(principal, projectId, parseBody(rankIssueBody, body))
  }
}
