// -- Imports bibliothèques --
import { Controller, Get, Param, Query } from '@nestjs/common'

// -- Imports internes --
import { activityQuery } from './activity.schemas.js'
import { ActivityService } from './activity.service.js'
import type { ActivityPage } from './activity.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Le flux d'activité : celui d'un projet, et celui de tous les projets que la personne lit. */
@Controller()
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @RequirePermission('project.read', PROJECT)
  @Get('projects/:projectId/activity')
  project(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<ActivityPage> {
    return this.activity.feed(principal, parseBody(activityQuery, query), projectId)
  }

  @Authenticated()
  @Get('activity')
  mine(@CurrentPrincipal() principal: Principal, @Query() query: unknown): Promise<ActivityPage> {
    return this.activity.feed(principal, parseBody(activityQuery, query))
  }
}
