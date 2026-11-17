// -- Imports bibliothèques --
import { Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { EventRepo } from './event.repo.js'
import type { DeadEventView, EventStateView } from './event.types.js'
import { resourceId } from '../../admin/admin-params.js'
import { AuditService } from '../../audit/audit.service.js'
import { conflict } from '../../authz/conflict.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const
const LIST_LIMIT = 100

/** Les événements abandonnés des liens d'un projet : leur liste (genre, date, code d'erreur) et leur rejeu. */
@Controller('projects/:projectId/gitlab/events')
export class DeadEventsController {
  constructor(
    private readonly events: EventRepo,
    private readonly audit: AuditService,
  ) {}

  @RequirePermission('project.settings.manage', PROJECT)
  @Get('dead')
  async list(@Param('projectId') projectId: string): Promise<{ events: DeadEventView[] }> {
    return { events: await this.events.listDead(projectId, LIST_LIMIT) }
  }

  @RequirePermission('project.settings.manage', PROJECT)
  @Post(':eventId/replay')
  @HttpCode(200)
  async replay(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('eventId') eventId: string,
  ): Promise<EventStateView> {
    const id = resourceId(eventId)
    if (!(await this.events.replay(projectId, id, new Date()))) {
      if (!(await this.events.existsInProject(projectId, id))) {
        throw new NotFoundException()
      }
      throw conflict('event_not_dead')
    }
    await this.audit.record({
      actorId: principal.userId,
      action: 'gitlab.event_replay',
      targetType: 'gitlab_event',
      targetId: id,
      data: { projectId },
    })

    return { id, state: 'pending' }
  }
}
