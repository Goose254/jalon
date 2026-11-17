// -- Imports bibliothèques --
import { Controller, Get, Param, Query } from '@nestjs/common'

// -- Imports internes --
import { backlogQuery } from './backlog.schemas.js'
import { BacklogService } from './backlog.service.js'
import type { BacklogView } from './backlog.types.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Le backlog du projet : ses tickets non terminés dans l'ordre du rang, groupés par sprint quand les sprints sont activés. */
@Controller('projects/:projectId/backlog')
export class BacklogController {
  constructor(private readonly backlog: BacklogService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  read(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<BacklogView> {
    return this.backlog.read(principal, projectId, parseBody(backlogQuery, query))
  }
}
