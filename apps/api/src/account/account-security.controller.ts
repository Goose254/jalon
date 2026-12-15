// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Inject, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { AccountSecurityService } from './account-security.service.js'
import type { SecuritySummary } from './account-security.service.js'
import { passwordOf, withReauth } from './reauth.schemas.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import type { TotpEnrollment } from '../credentials/totp.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, GuestAllowed } from '../security/route-markers.js'

const currentBody = withReauth({})
const passwordBody = withReauth({ newPassword: z.string().max(1000) })
const confirmBody = withReauth({ code: z.string().max(32) })

/** Identifiants du compte connecté : mot de passe, authentificateur, codes de secours. Chaque changement prouve une authentification récente (voir `withReauth`). */
@Controller('account')
export class AccountSecurityController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly security: AccountSecurityService,
  ) {}

  @Authenticated()
  @GuestAllowed('GST-02')
  @Get('security')
  summary(@CurrentPrincipal() principal: Principal): Promise<SecuritySummary> {
    return this.security.summary(principal)
  }

  @Authenticated()
  @GuestAllowed('GST-03')
  @Post('password')
  @HttpCode(204)
  async changePassword(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const parsed = parseBody(passwordBody, body)
    await this.security.changePassword(
      principal,
      passwordOf(parsed),
      parsed.newPassword,
      originOf(request, this.config).ip,
    )
  }

  @Authenticated()
  @GuestAllowed('GST-04')
  @Post('totp/start')
  @HttpCode(200)
  startTotp(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<TotpEnrollment> {
    return this.security.startTotp(
      principal,
      passwordOf(parseBody(currentBody, body)),
      originOf(request, this.config).ip,
    )
  }

  @Authenticated()
  @GuestAllowed('GST-05')
  @Post('totp/confirm')
  @HttpCode(204)
  async confirmTotp(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const parsed = parseBody(confirmBody, body)
    await this.security.confirmTotp(
      principal,
      passwordOf(parsed),
      parsed.code,
      originOf(request, this.config).ip,
    )
  }

  @Authenticated()
  @Delete('totp')
  @HttpCode(204)
  async removeTotp(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    await this.security.removeTotp(
      principal,
      passwordOf(parseBody(currentBody, body)),
      originOf(request, this.config).ip,
    )
  }

  @Authenticated()
  @GuestAllowed('GST-06')
  @Post('recovery-codes/regenerate')
  @HttpCode(200)
  async regenerate(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ recoveryCodes: string[] }> {
    return {
      recoveryCodes: await this.security.regenerateRecoveryCodes(
        principal,
        passwordOf(parseBody(currentBody, body)),
        originOf(request, this.config).ip,
      ),
    }
  }
}
