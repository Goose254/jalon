// -- Imports bibliothèques --
import { guestSwitchSchema } from '@jalon/shared'
import type { GuestScopeView } from '@jalon/shared'
import { Body, Controller, Get, Param, Put } from '@nestjs/common'

// -- Imports internes --
import { GuestScopeService } from './guest-scope.service.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const
const SPACE = { space: 'params.spaceId' } as const

/**
 * Les invités d'un projet : l'interrupteur et les invités que l'administration y a rattachés, sous
 * `project.guests.manage`. Aucune invitation ni aucun rattachement ici : ce sont des gestes de l'instance.
 */
@Controller('projects/:projectId/guests')
export class ProjectGuestsController {
  constructor(private readonly guests: GuestScopeService) {}

  @RequirePermission('project.guests.manage', PROJECT)
  @Get()
  view(@Param('projectId') projectId: string): Promise<GuestScopeView> {
    return this.guests.view({ kind: 'project', projectId })
  }

  @RequirePermission('project.guests.manage', PROJECT)
  @Put('settings')
  setSwitch(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<GuestScopeView> {
    const { enabled } = parseBody(guestSwitchSchema, body)

    return this.guests.setSwitch(principal, { kind: 'project', projectId }, enabled)
  }
}

/**
 * Les invités d'un espace autonome, mêmes règles que pour un projet. La base de connaissances d'un projet suit le
 * projet : ses routes répondent 404 ici.
 */
@Controller('spaces/:spaceId/guests')
export class SpaceGuestsController {
  constructor(private readonly guests: GuestScopeService) {}

  @RequirePermission('project.guests.manage', SPACE)
  @Get()
  view(@Param('spaceId') spaceId: string): Promise<GuestScopeView> {
    return this.guests.view({ kind: 'space', spaceId })
  }

  @RequirePermission('project.guests.manage', SPACE)
  @Put('settings')
  setSwitch(
    @CurrentPrincipal() principal: Principal,
    @Param('spaceId') spaceId: string,
    @Body() body: unknown,
  ): Promise<GuestScopeView> {
    const { enabled } = parseBody(guestSwitchSchema, body)

    return this.guests.setSwitch(principal, { kind: 'space', spaceId }, enabled)
  }
}
