// -- Imports bibliothèques --
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import type { RequestOrigin } from './request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserService } from '../identity/user.service.js'
import { clearPendingCookie } from '../pending/pending-cookie.js'
import { PendingService } from '../pending/pending.service.js'
import { setSessionCookie } from '../session/session-cookie.js'
import { SessionService } from '../session/session.service.js'
import type { SignInMethod } from '../session/session.types.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

/**
 * Seul endroit où une session s'ouvre : elle remplace l'état en attente, dont l'enregistrement
 * est détruit et le cookie effacé dans la même réponse. La session d'un invité ne s'ouvre que par la connexion locale
 * et tant que l'instance accepte des invités ; elle est marquée comme telle et suit des durées plus courtes.
 */
@Injectable()
export class SessionOpenerService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly sessions: SessionService,
    private readonly pending: PendingService,
    private readonly users: UserService,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  async open(
    response: Response,
    userId: string,
    pendingId: string,
    origin: RequestOrigin,
    method: SignInMethod = 'local',
  ): Promise<void> {
    const account = await this.users.findSignInById(userId)
    const guest = account?.kind === 'guest'
    if (
      account === null ||
      (guest && (method !== 'local' || !(await this.guestSwitch.enabled())))
    ) {
      await this.pending.destroy(pendingId)
      throw new UnauthorizedException()
    }
    const sessionId = await this.sessions.create({
      userId,
      ip: origin.ip,
      userAgent: origin.userAgent,
      method,
      ...(guest ? { guest: true } : {}),
    })
    setSessionCookie(response, this.config, sessionId)
    await this.pending.destroy(pendingId)
    clearPendingCookie(response, this.config)
    await this.users.touchLastSignIn(userId)
  }
}
