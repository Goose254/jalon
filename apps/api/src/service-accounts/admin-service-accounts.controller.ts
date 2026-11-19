// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { ServiceAccountGrantsService } from './service-account-grants.service.js'
import {
  addGrantBody,
  createServiceAccountBody,
  deleteQuery,
  updateServiceAccountBody,
} from './service-account.schemas.js'
import { ServiceAccountService } from './service-account.service.js'
import type {
  GrantableRoleView,
  ServiceAccountDetail,
  ServiceAccountGrantView,
  ServiceAccountView,
} from './service-account.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const KEY = 'instance.service_accounts.manage'

/** Comptes de service : cycle de vie et accords. Réservé à qui gère les comptes de service. */
@Controller('admin/service-accounts')
export class AdminServiceAccountsController {
  constructor(
    private readonly accounts: ServiceAccountService,
    private readonly grants: ServiceAccountGrantsService,
  ) {}

  @RequirePermission(KEY)
  @Get()
  async list(): Promise<{ serviceAccounts: ServiceAccountView[] }> {
    return { serviceAccounts: await this.accounts.list() }
  }

  /** Déclarée avant `:id` : "grantable-roles" ne doit pas être lu comme un identifiant. */
  @RequirePermission(KEY)
  @Get('grantable-roles')
  async grantableRoles(
    @CurrentPrincipal() principal: Principal,
  ): Promise<{ roles: GrantableRoleView[] }> {
    return { roles: await this.grants.grantableRoles(principal) }
  }

  @RequirePermission(KEY)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<ServiceAccountView> {
    return this.accounts.create(principal, parseBody(createServiceAccountBody, body))
  }

  @RequirePermission(KEY)
  @Get(':id')
  get(@Param('id') id: string): Promise<ServiceAccountDetail> {
    return this.accounts.detail(resourceId(id))
  }

  @RequirePermission(KEY)
  @Patch(':id')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ServiceAccountView> {
    return this.accounts.update(
      principal,
      resourceId(id),
      parseBody(updateServiceAccountBody, body),
    )
  }

  @RequirePermission(KEY)
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<ServiceAccountView> {
    return this.accounts.deactivate(principal, resourceId(id))
  }

  @RequirePermission(KEY)
  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<ServiceAccountView> {
    return this.accounts.reactivate(principal, resourceId(id))
  }

  @RequirePermission(KEY)
  @Delete(':id')
  @HttpCode(204)
  delete(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Query() query: unknown,
  ): Promise<void> {
    return this.accounts.delete(
      principal,
      resourceId(id),
      parseBody(deleteQuery, query).force === 'true',
    )
  }

  @RequirePermission(KEY)
  @Get(':id/grants')
  async listGrants(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ): Promise<{ grants: ServiceAccountGrantView[] }> {
    return { grants: await this.grants.list(principal, resourceId(id)) }
  }

  @RequirePermission(KEY)
  @Post(':id/grants')
  addGrant(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<ServiceAccountGrantView> {
    const input = parseBody(addGrantBody, body)

    return this.grants.add(principal, resourceId(id), {
      role: input.role,
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.spaceId === undefined ? {} : { spaceId: input.spaceId }),
    })
  }

  @RequirePermission(KEY)
  @Delete(':id/grants/:bindingId')
  @HttpCode(204)
  removeGrant(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Param('bindingId') bindingId: string,
  ): Promise<void> {
    return this.grants.remove(principal, resourceId(id), resourceId(bindingId))
  }
}
