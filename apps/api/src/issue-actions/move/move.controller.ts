// -- Imports bibliothèques --
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { IssueMoveService } from './issue-move.service.js'
import { moveIssueBody, movePreviewBody } from './move.schemas.js'
import type { MovePlan } from './move.types.js'
import { parseBody } from '../../auth/request-context.js'
import { issueNumber } from '../../issues/issue-params.js'
import type { IssueView } from '../../issues/issue.types.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Déplacement d'un ticket dans un autre projet : l'aperçu de la correspondance, puis le déplacement. */
@Controller('projects/:projectId/issues/:number/move')
export class MoveController {
  constructor(private readonly moves: IssueMoveService) {}

  // L'aperçu ne change rien : c'est une lecture, mais elle expose le projet de destination à qui peut déplacer.
  @RequirePermission('issue.move', PROJECT)
  @Post('preview')
  @HttpCode(200)
  preview(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<MovePlan> {
    return this.moves.preview(
      principal,
      projectId,
      issueNumber(number),
      parseBody(movePreviewBody, body),
    )
  }

  @RequirePermission('issue.move', PROJECT)
  @Post()
  @HttpCode(200)
  move(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<{ issue: IssueView; subtasks: IssueView[]; plan: MovePlan }> {
    return this.moves.move(
      principal,
      projectId,
      issueNumber(number),
      parseBody(moveIssueBody, body),
    )
  }
}
