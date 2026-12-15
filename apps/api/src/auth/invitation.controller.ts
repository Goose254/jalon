// -- Imports bibliothèques --
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { AuthThrottleService } from './auth-throttle.service.js'
import { EnrollmentService } from './enrollment.service.js'
import { originOf, parseBody } from './request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { InvitationService } from '../identity/invitation.service.js'
import { readPendingId, setPendingCookie } from '../pending/pending-cookie.js'
import { PendingService } from '../pending/pending.service.js'
import { Public } from '../security/route-markers.js'

const passwordBody = z.object({ password: z.string().max(1000) })

export type InvitationResponse = {
  email: string
  purpose: 'invite' | 'reset'
}

/** Acceptation d'une invitation : lecture du lien puis choix du mot de passe. */
@Controller('auth/invitations')
export class InvitationController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly throttle: AuthThrottleService,
    private readonly invitations: InvitationService,
    private readonly enrollment: EnrollmentService,
    private readonly pending: PendingService,
  ) {}

  @Public('EXP-06')
  @Get(':token')
  async read(@Param('token') token: string, @Req() request: Request): Promise<InvitationResponse> {
    await this.throttle.invitationRoute(originOf(request, this.config).ip)
    const invitation = await this.invitations.findOpenByToken(token)
    if (invitation === null) {
      throw new NotFoundException()
    }

    // L'invitation d'un invité s'accepte comme une autre : la réponse publique ne dit pas de quel genre est le compte.
    return { email: invitation.email, purpose: invitation.purpose === 'reset' ? 'reset' : 'invite' }
  }

  @Public('EXP-06')
  @Post(':token/password')
  @HttpCode(200)
  async setPassword(
    @Param('token') token: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ stage: 'enrollment' }> {
    const origin = originOf(request, this.config)
    await this.throttle.invitationRoute(origin.ip)
    const { password } = parseBody(passwordBody, body)
    const invitation = await this.invitations.findOpenByToken(token)
    if (invitation === null) {
      throw new NotFoundException()
    }
    const problem = this.enrollment.checkPassword(password)
    if (problem !== null) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Mot de passe refusé.',
        reason: problem,
      })
    }

    // Un état en attente laissé par une tentative précédente ne survit pas.
    const previous = readPendingId(request, this.config)
    if (previous !== null) {
      await this.pending.destroy(previous)
    }
    const pendingId = await this.enrollment.setPassword(invitation, password, origin)
    setPendingCookie(response, this.config, pendingId)

    return { stage: 'enrollment' }
  }
}
