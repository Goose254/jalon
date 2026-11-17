// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { resourceId } from './admin-params.js'
import { GrantAdminService } from './grant-admin.service.js'
import { parseBody } from '../auth/request-context.js'
import type { BindingView } from '../authz/binding.view.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const grantBody = z
  .object({
    principalType: z.enum(['user', 'group']),
    principalId: z.uuid(),
    role: z.string().min(1).max(80),
  })
  .strict()

/** Rôles d'instance accordés à des comptes ou à des groupes. */
@Controller('admin/grants')
export class AdminGrantsController {
  constructor(private readonly grants: GrantAdminService) {}

  @RequirePermission('instance.roles.manage')
  @Get()
  async list(): Promise<{ grants: BindingView[] }> {
    return { grants: await this.grants.list() }
  }

  @RequirePermission('instance.roles.manage')
  @Post()
  add(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<BindingView> {
    return this.grants.add(principal, parseBody(grantBody, body))
  }

  @RequirePermission('instance.roles.manage')
  @Delete(':bindingId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('bindingId') bindingId: string,
  ): Promise<void> {
    return this.grants.remove(principal, resourceId(bindingId))
  }
}
