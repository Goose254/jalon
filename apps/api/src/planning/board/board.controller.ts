// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { boardQuery, moveCardBody } from './board.schemas.js'
import { BoardService } from './board.service.js'
import type { BoardView } from './board.types.js'
import { parseBody } from '../../auth/request-context.js'
import type { IssueView } from '../../issues/issue.types.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Le tableau du projet : ses colonnes (les statuts), ses cartes, et le déplacement d'une carte. */
@Controller('projects/:projectId/board')
export class BoardController {
  constructor(private readonly board: BoardService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  read(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<BoardView> {
    return this.board.read(principal, projectId, parseBody(boardQuery, query))
  }

  // Les droits dépendent du déplacement (changer de colonne ou classer dans la colonne) : le service les décide.
  @RequirePermission('project.read', PROJECT)
  @Post('move')
  @HttpCode(200)
  move(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    return this.board.move(principal, projectId, parseBody(moveCardBody, body))
  }
}
