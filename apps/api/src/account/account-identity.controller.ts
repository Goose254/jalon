// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { AccountIdentityService } from './account-identity.service.js'
import type { LinkedIdentityView } from './account-identity.service.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { setPendingCookie } from '../pending/pending-cookie.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

const currentBody = z.object({ currentPassword: z.string().max(1000) })

/** Association du compte connecté à son identité chez le fournisseur de connexion unique. */
@Controller('account/identity')
export class AccountIdentityController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly identity: AccountIdentityService,
  ) {}

  @Authenticated()
  @Get()
  async current(@CurrentPrincipal() principal: Principal): Promise<{
    linked: LinkedIdentityView | null
  }> {
    return { linked: await this.identity.current(principal) }
  }

  /** Démarre l'association : l'adresse du fournisseur est rendue, le navigateur y va lui-même. */
  @Authenticated()
  @Post('link')
  @HttpCode(200)
  async link(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ url: string }> {
    const { currentPassword } = parseBody(currentBody, body)
    const started = await this.identity.start(
      principal,
      currentPassword,
      originOf(request, this.config),
    )
    setPendingCookie(response, this.config, started.transactionId)

    return { url: started.url.href }
  }

  @Authenticated()
  @Delete()
  @HttpCode(204)
  async unlink(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const { currentPassword } = parseBody(currentBody, body)
    await this.identity.unlink(principal, currentPassword, originOf(request, this.config).ip)
  }
}
