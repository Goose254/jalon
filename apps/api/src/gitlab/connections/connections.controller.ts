// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { createConnectionBody, updateConnectionBody } from './connection.schemas.js'
import { ConnectionService } from './connection.service.js'
import type { ConnectionView } from './connection.types.js'
import { resourceId } from '../../admin/admin-params.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

/** Les connexions GitLab de l'instance : réservées à qui gère les intégrations. */
@Controller('admin/integrations/gitlab/connections')
export class ConnectionsController {
  constructor(private readonly connections: ConnectionService) {}

  @RequirePermission('instance.integrations.manage')
  @Get()
  list(): Promise<{ connections: ConnectionView[] }> {
    return this.connections.list()
  }

  @RequirePermission('instance.integrations.manage')
  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<ConnectionView> {
    return this.connections.create(principal, parseBody(createConnectionBody, body))
  }

  @RequirePermission('instance.integrations.manage')
  @Patch(':connectionId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('connectionId') connectionId: string,
    @Body() body: unknown,
  ): Promise<ConnectionView> {
    return this.connections.update(
      principal,
      resourceId(connectionId),
      parseBody(updateConnectionBody, body),
    )
  }

  @RequirePermission('instance.integrations.manage')
  @Delete(':connectionId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('connectionId') connectionId: string,
  ): Promise<void> {
    return this.connections.remove(principal, resourceId(connectionId))
  }
}
