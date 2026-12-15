// -- Imports bibliothèques --
import type { AvatarColor, AvatarRef, DisplayPreferences, PermissionKey } from '@jalon/shared'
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
import { AuthzService } from '../authz/authz.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import { UserService } from '../identity/user.service.js'
import { clientAddress } from '../security/client-address.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, GuestAllowed } from '../security/route-markers.js'
import { clearSessionCookie } from '../session/session-cookie.js'
import { SessionService } from '../session/session.service.js'
import type { SignInMethod } from '../session/session.types.js'

export type MeResponse = {
  id: string
  email: string
  displayName: string
  isInstanceAdmin: boolean
}

/** Le compte connecté, la méthode par laquelle sa session a été ouverte, ses permissions d'instance et ses préférences. */
export type SessionMeResponse = MeResponse & {
  signInMethod: SignInMethod
  instancePermissions: PermissionKey[]
  /** Couleur d'avatar choisie, ou `null` : celle d'origine. */
  avatarColor: AvatarColor | null
  /** Avatar de la personne : initiales, image intégrée ou image déposée. */
  avatar: AvatarRef
  /** Préférences d'affichage : l'interface les applique au chargement, sur tous les navigateurs de la personne. */
  preferences: DisplayPreferences
}

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly users: UserService,
    private readonly profiles: UserProfileRepo,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly authz: AuthzService,
  ) {}

  @Authenticated()
  @Get('me')
  async me(@CurrentPrincipal() principal: Principal): Promise<SessionMeResponse> {
    const [user, session, instancePermissions, profile, preferences] = await Promise.all([
      this.users.findById(principal.userId),
      this.sessions.read(principal.sessionId),
      this.authz.instancePermissions(principal),
      this.profiles.findProfile(principal.userId),
      this.profiles.findPreferences(principal.userId),
    ])
    if (user === null || session === null || profile === null || preferences === null) {
      throw new UnauthorizedException()
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isInstanceAdmin: user.isInstanceAdmin,
      signInMethod: session.method,
      instancePermissions,
      avatarColor: profile.avatarColor,
      avatar: profile.avatar,
      preferences,
    }
  }

  @Authenticated()
  @GuestAllowed('GST-01')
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
