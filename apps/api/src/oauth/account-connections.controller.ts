// -- Imports bibliothèques --
import { Controller, Delete, Get, HttpCode, Inject, Param, Req } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { ConnectionService } from './connection.service.js'
import { personalEnabled } from './oauth-urls.js'
import type { ConnectionView } from './oauth.types.js'
import { resourceId } from '../admin/admin-params.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/**
 * Assistants connectés au compte de la personne : la liste, et la révocation, sans mot de passe à redonner. La liste dit
 * aussi si l'administrateur a activé les connexions personnelles ; une connexion restée d'avant se révoque toujours.
 */
@Controller('account/assistants')
export class AccountConnectionsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly connections: ConnectionService,
  ) {}

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
  ): Promise<{ enabled: boolean; connections: ConnectionView[] }> {
    return {
      enabled: personalEnabled(this.config),
      connections: await this.connections.list(principal.userId),
    }
  }

  @Authenticated()
  @Delete(':connectionId')
  @HttpCode(204)
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('connectionId') connectionId: string,
    @Req() request: Request,
  ): Promise<void> {
    return this.connections.revokeOf(principal.userId, resourceId(connectionId), {
      actorId: principal.userId,
      reason: 'person',
      ip: originOf(request, this.config).ip,
    })
  }
}
