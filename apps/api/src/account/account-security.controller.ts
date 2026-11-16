// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Inject, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { AccountSecurityService } from './account-security.service.js'
import type { SecuritySummary } from './account-security.service.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import type { TotpEnrollment } from '../credentials/totp.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

const currentBody = z.object({ currentPassword: z.string().max(1000) })
const passwordBody = currentBody.extend({ newPassword: z.string().max(1000) })
const confirmBody = currentBody.extend({ code: z.string().max(32) })

/** Identifiants du compte connecté : mot de passe, authentificateur, codes de secours. */
@Controller('account')
export class AccountSecurityController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly security: AccountSecurityService,
  ) {}

  @Authenticated()
  @Get('security')
  summary(@CurrentPrincipal() principal: Principal): Promise<SecuritySummary> {
    return this.security.summary(principal)
  }

  @Authenticated()
  @Post('password')
  @HttpCode(204)
  async changePassword(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const { currentPassword, newPassword } = parseBody(passwordBody, body)
    await this.security.changePassword(
      principal,
      currentPassword,
      newPassword,
      originOf(request, this.config).ip,
    )
  }

  @Authenticated()
  @Post('totp/start')
  @HttpCode(200)
  startTotp(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<TotpEnrollment> {
    const { currentPassword } = parseBody(currentBody, body)

    return this.security.startTotp(principal, currentPassword, originOf(request, this.config).ip)
  }

  @Authenticated()
  @Post('totp/confirm')
  @HttpCode(204)
  async confirmTotp(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const { currentPassword, code } = parseBody(confirmBody, body)
    await this.security.confirmTotp(
      principal,
      currentPassword,
      code,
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
    const { currentPassword } = parseBody(currentBody, body)
    await this.security.removeTotp(principal, currentPassword, originOf(request, this.config).ip)
  }

  @Authenticated()
  @Post('recovery-codes/regenerate')
  @HttpCode(200)
  async regenerate(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ recoveryCodes: string[] }> {
    const { currentPassword } = parseBody(currentBody, body)

    return {
      recoveryCodes: await this.security.regenerateRecoveryCodes(
        principal,
        currentPassword,
        originOf(request, this.config).ip,
      ),
    }
  }
}
