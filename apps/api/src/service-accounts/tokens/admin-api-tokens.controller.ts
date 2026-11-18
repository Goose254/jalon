// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { ApiTokenService } from './api-token.service.js'
import { resourceId } from '../../admin/admin-params.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { createTokenBody } from '../service-account.schemas.js'
import type { ApiTokenView, CreatedApiToken } from '../service-account.types.js'

const KEY = 'instance.service_accounts.manage'

/** Jetons d'API d'un compte de service : la valeur d'un jeton n'est servie qu'à sa création. */
@Controller('admin/service-accounts/:id/tokens')
export class AdminApiTokensController {
  constructor(private readonly tokens: ApiTokenService) {}

  @RequirePermission(KEY)
  @Get()
  async list(@Param('id') id: string): Promise<{ tokens: ApiTokenView[] }> {
    return { tokens: await this.tokens.list(resourceId(id)) }
  }

  @RequirePermission(KEY)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<CreatedApiToken> {
    return this.tokens.create(principal, resourceId(id), parseBody(createTokenBody, body))
  }

  @RequirePermission(KEY)
  @Delete(':tokenId')
  @HttpCode(204)
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Param('tokenId') tokenId: string,
  ): Promise<void> {
    return this.tokens.revoke(principal, resourceId(id), resourceId(tokenId))
  }
}
