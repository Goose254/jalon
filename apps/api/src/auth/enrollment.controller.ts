// -- Imports bibliothèques --
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/server'
import type { Request, Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { AuthThrottleService } from './auth-throttle.service.js'
import type { MeResponse } from './auth.controller.js'
import { EnrollmentService } from './enrollment.service.js'
import type { EnrollmentState } from './enrollment.service.js'
import { originOf, parseBody } from './request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { registrationBody } from '../credentials/passkey.schemas.js'
import type { TotpEnrollment } from '../credentials/totp.service.js'
import { readPendingId } from '../pending/pending-cookie.js'
import { Public } from '../security/route-markers.js'

const codeBody = z.object({ code: z.string().max(32) })
const completeBody = z.object({ acknowledged: z.literal(true) })

/** Codes de secours : dix au premier facteur confirmé, une liste vide ensuite. */
export type RecoveryCodesResponse = {
  recoveryCodes: string[]
}

/**
 * Suite de l'acceptation d'une invitation : second facteur (authentificateur ou clé d'accès), codes de secours, activation. Toutes les
 * routes exigent l'état en attente de l'étape d'enrôlement ; sans lui, 401.
 */
@Controller('auth/enrollment')
export class EnrollmentController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly throttle: AuthThrottleService,
    private readonly enrollment: EnrollmentService,
  ) {}

  @Public('EXP-06')
  @Post('totp/start')
  @HttpCode(200)
  async startTotp(@Req() request: Request): Promise<TotpEnrollment> {
    const state = await this.enter(request)

    return this.enrollment.startTotp(state)
  }

  @Public('EXP-06')
  @Post('totp/confirm')
  @HttpCode(200)
  async confirmTotp(
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<RecoveryCodesResponse> {
    const { code } = parseBody(codeBody, body)
    const state = await this.enter(request)
    await this.throttle.secondFactorAttempt(state.pendingId)
    const codes = await this.enrollment.confirmTotp(state, code, originOf(request, this.config))
    if (codes === null) {
      throw new BadRequestException({ statusCode: 400, message: 'Code invalide.' })
    }

    return { recoveryCodes: codes }
  }

  @Public('EXP-06')
  @Post('passkey/options')
  @HttpCode(200)
  async passkeyOptions(@Req() request: Request): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const state = await this.enter(request)

    return this.enrollment.passkeyOptions(state)
  }

  @Public('EXP-06')
  @Post('passkey/verify')
  @HttpCode(200)
  async passkeyVerify(
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<RecoveryCodesResponse> {
    const { response, name } = parseBody(registrationBody, body)
    const state = await this.enter(request)
    await this.throttle.secondFactorAttempt(state.pendingId)
    const result = await this.enrollment.confirmPasskey(
      state,
      response,
      name,
      originOf(request, this.config),
    )
    if (!result.ok) {
      if (result.reason === 'duplicate') {
        throw new ConflictException('Clé déjà enregistrée.')
      }
      throw new BadRequestException({ statusCode: 400, message: 'Clé refusée.' })
    }

    return { recoveryCodes: result.recoveryCodes }
  }

  @Public('EXP-06')
  @Post('complete')
  @HttpCode(200)
  async complete(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse> {
    parseBody(completeBody, body)
    const state = await this.enter(request)
    const user = await this.enrollment.complete(response, state, originOf(request, this.config))

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isInstanceAdmin: user.isInstanceAdmin,
    }
  }

  /** Limite par adresse, puis l'enrôlement en cours ; 401 sans état valable. */
  private async enter(request: Request): Promise<EnrollmentState> {
    await this.throttle.invitationRoute(originOf(request, this.config).ip)
    const state = await this.enrollment.resolve(readPendingId(request, this.config))
    if (state === null) {
      throw new UnauthorizedException()
    }

    return state
  }
}
