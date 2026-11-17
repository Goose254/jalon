// -- Imports bibliothèques --
import { ROLE_SCOPES } from '@jalon/shared'
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { RoleAdminService } from './role-admin.service.js'
import type { PermissionArea, RoleView } from './role-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const name = z.string().trim().min(1).max(80)
const keys = z.array(z.string().max(80)).max(100)

const createBody = z
  .object({
    name,
    scope: z.enum(ROLE_SCOPES).optional(),
    keys: keys.optional(),
    copyFrom: z.string().min(1).max(80).optional(),
  })
  .strict()

const updateBody = z
  .object({ name: name.optional(), keys: keys.optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0)

/** Rôles de l'instance et catalogue des permissions pour l'éditeur. */
@Controller('admin')
export class AdminRolesController {
  constructor(private readonly roles: RoleAdminService) {}

  @RequirePermission('instance.roles.manage')
  @Get('roles')
  async list(): Promise<{ roles: RoleView[] }> {
    return { roles: await this.roles.list() }
  }

  @RequirePermission('instance.roles.manage')
  @Get('permissions')
  permissions(): { areas: PermissionArea[] } {
    return { areas: this.roles.catalogue() }
  }

  @RequirePermission('instance.roles.manage')
  @Post('roles')
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<RoleView> {
    return this.roles.create(principal, parseBody(createBody, body))
  }

  @RequirePermission('instance.roles.manage')
  @Patch('roles/:id')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<RoleView> {
    const change = parseBody(updateBody, body)

    return this.roles.update(principal, resourceId(id), change)
  }

  @RequirePermission('instance.roles.manage')
  @Delete('roles/:id')
  @HttpCode(204)
  delete(@CurrentPrincipal() principal: Principal, @Param('id') id: string): Promise<void> {
    return this.roles.delete(principal, resourceId(id))
  }
}
