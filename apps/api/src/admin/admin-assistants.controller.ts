// -- Imports bibliothèques --
import { Controller, Delete, Get, HttpCode, Inject, Param, Req } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { UserAdminService } from './user-admin.service.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { ConnectionService } from '../oauth/connection.service.js'
import type { ConnectionView } from '../oauth/oauth.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

/**
 * Assistants connectés d'un compte, vus et révoqués par un administrateur des comptes. Révoquer celui d'un administrateur
 * de l'instance demande, comme toute action sur ce compte, de tenir toutes les clés d'instance.
 */
@Controller('admin/users/:id/assistants')
export class AdminAssistantsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly admin: UserAdminService,
    private readonly connections: ConnectionService,
  ) {}

  @RequirePermission('instance.users.manage')
  @Get()
  async list(@Param('id') id: string): Promise<{ connections: ConnectionView[] }> {
    await this.admin.requireUser(resourceId(id))

    return { connections: await this.connections.list(id) }
  }

  @RequirePermission('instance.users.manage')
  @Delete(':connectionId')
  @HttpCode(204)
  async revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Param('connectionId') connectionId: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.admin.assertMayActOn(resourceId(id), principal.userId)
    await this.admin.requireUser(id)
    await this.connections.revokeOf(id, resourceId(connectionId), {
      actorId: principal.userId,
      reason: 'administrator',
      ip: originOf(request, this.config).ip,
    })
  }
}
