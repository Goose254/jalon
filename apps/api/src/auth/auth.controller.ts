// -- Imports bibliothèques --
import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserService } from '../identity/user.service.js'
import { clientAddress } from '../security/client-address.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'
import { clearSessionCookie } from '../session/session-cookie.js'
import { SessionService } from '../session/session.service.js'
import type { SignInMethod } from '../session/session.types.js'

export type MeResponse = {
  id: string
  email: string
  displayName: string
  isInstanceAdmin: boolean
}

/** Le compte connecté et la méthode par laquelle sa session a été ouverte. */
export type SessionMeResponse = MeResponse & { signInMethod: SignInMethod }

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly users: UserService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  @Authenticated()
  @Get('me')
  async me(@CurrentPrincipal() principal: Principal): Promise<SessionMeResponse> {
    const [user, session] = await Promise.all([
      this.users.findById(principal.userId),
      this.sessions.read(principal.sessionId),
    ])
    if (user === null || session === null) {
      throw new UnauthorizedException()
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isInstanceAdmin: user.isInstanceAdmin,
      signInMethod: session.method,
    }
  }

  @Authenticated()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.destroy(principal.sessionId)
    clearSessionCookie(response, this.config)
    await this.audit.record({
      actorId: principal.userId,
      action: 'auth.logout',
      targetType: 'user',
      targetId: principal.userId,
      ip: clientAddress(request, this.config.TRUSTED_PROXY_HOPS),
    })
  }
}
