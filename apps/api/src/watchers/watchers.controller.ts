// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { addWatcherBody } from './watcher.schemas.js'
import { WatcherService } from './watcher.service.js'
import type { WatcherView } from './watcher.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Observateurs d'un ticket : liste, suivi de soi-même ou d'un autre compte, fin du suivi. */
@Controller('projects/:projectId/issues/:number/watchers')
export class WatchersController {
  constructor(private readonly watchers: WatcherService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  async list(
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<{ watchers: WatcherView[] }> {
    return { watchers: await this.watchers.list(projectId, issueNumber(number)) }
  }

  // Suivre un autre compte demande `issue.edit.any` : le service le décide, la route n'exige que la lecture.
  @RequirePermission('project.read', PROJECT)
  @Post()
  @HttpCode(200)
  add(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<WatcherView> {
    return this.watchers.add(
      principal,
      projectId,
      issueNumber(number),
      parseBody(addWatcherBody, body).userId,
    )
  }

  @RequirePermission('project.read', PROJECT)
  @Delete(':userId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    return this.watchers.remove(principal, projectId, issueNumber(number), resourceId(userId))
  }
}
