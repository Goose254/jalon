// -- Imports bibliothèques --
import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common'
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/server'
import type { Request, Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { LoginService } from './login.service.js'
import type { SecondFactor } from './login.service.js'
import { originOf, parseBody } from './request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { authenticationBody } from '../credentials/passkey.schemas.js'
import { readPendingId, setPendingCookie } from '../pending/pending-cookie.js'
import { PendingExpiredException } from '../pending/pending-expired.exception.js'
import { PendingService } from '../pending/pending.service.js'
import { Public } from '../security/route-markers.js'

const loginBody = z.object({ email: z.string().max(254), password: z.string().max(1000) })
const codeBody = z.object({ code: z.string().max(64) })

export type LoginResponse = {
  factors: readonly SecondFactor[]
}

/** Connexion locale : mot de passe (EXP-03), puis code de l'authentificateur, clé d'accès ou code de secours (EXP-04). */
@Controller('auth/login')
export class LoginController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly login: LoginService,
    private readonly pending: PendingService,
  ) {}

  @Public('EXP-03')
  @Post()
  @HttpCode(200)
  async password(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    const { email, password } = parseBody(loginBody, body)
    const previous = readPendingId(request, this.config)
    if (previous !== null) {
      await this.pending.destroy(previous)
    }
    const step = await this.login.checkPassword(email, password, originOf(request, this.config))
    setPendingCookie(response, this.config, step.pendingId)

    return { factors: step.factors }
  }

  @Public('EXP-04')
  @Post('totp')
  @HttpCode(204)
  totp(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    return this.secondFactor('totp', body, request, response)
  }

  @Public('EXP-04')
  @Post('recovery')
  @HttpCode(204)
  recovery(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    return this.secondFactor('recovery', body, request, response)
  }

  @Public('EXP-04')
  @Post('passkey/options')
  @HttpCode(200)
  passkeyOptions(@Req() request: Request): Promise<PublicKeyCredentialRequestOptionsJSON> {
    return this.login.passkeyOptions(this.pendingIdOf(request))
  }

  @Public('EXP-04')
  @Post('passkey/verify')
  @HttpCode(204)
  async passkeyVerify(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const { response: assertion } = parseBody(authenticationBody, body)
    await this.login.completePasskey(
      response,
      this.pendingIdOf(request),
      assertion,
      originOf(request, this.config),
    )
  }

  private pendingIdOf(request: Request): string {
    const pendingId = readPendingId(request, this.config)
    if (pendingId === null) {
      throw new PendingExpiredException()
    }

    return pendingId
  }

  private async secondFactor(
    factor: 'totp' | 'recovery',
    body: unknown,
    request: Request,
    response: Response,
  ): Promise<void> {
    const { code } = parseBody(codeBody, body)
    await this.login.completeSecondFactor(
      response,
      this.pendingIdOf(request),
      factor,
      code,
      originOf(request, this.config),
    )
  }
}
