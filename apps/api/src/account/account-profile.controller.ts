// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Inject, Patch, Post, Req } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { AccountEmailService } from './account-email.service.js'
import {
  emailChangeBody,
  emailConfirmBody,
  preferencesBody,
  profileBody,
} from './account-profile.schemas.js'
import { AccountProfileService } from './account-profile.service.js'
import type { ProfileView } from './account-profile.service.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import type { UserPreferences } from '../identity/user-profile.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/**
 * Profil, adresse et préférences d'affichage du compte connecté. Rien n'y prend d'identifiant de compte : chaque route
 * ne lit et ne change que le compte de la session.
 */
@Controller('account')
export class AccountProfileController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly profile: AccountProfileService,
    private readonly emails: AccountEmailService,
  ) {}

  @Authenticated()
  @Get('profile')
  view(@CurrentPrincipal() principal: Principal): Promise<ProfileView> {
    return this.profile.view(principal)
  }

  @Authenticated()
  @Patch('profile')
  update(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<ProfileView> {
    return this.profile.update(
      principal,
      parseBody(profileBody, body),
      originOf(request, this.config).ip,
    )
  }

  /** Demande un changement d'adresse : la même réponse, que l'adresse soit libre ou non. */
  @Authenticated()
  @Post('email/change')
  @HttpCode(202)
  async requestEmailChange(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ requested: true }> {
    const { currentPassword, newEmail } = parseBody(emailChangeBody, body)
    await this.emails.request(
      principal,
      currentPassword,
      newEmail,
      originOf(request, this.config).ip,
    )

    return { requested: true }
  }

  @Authenticated()
  @Post('email/confirm')
  @HttpCode(204)
  async confirmEmailChange(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<void> {
    const { token } = parseBody(emailConfirmBody, body)
    await this.emails.confirm(principal, token, originOf(request, this.config).ip)
  }

  @Authenticated()
  @Get('preferences')
  preferences(@CurrentPrincipal() principal: Principal): Promise<UserPreferences> {
    return this.profile.preferences(principal)
  }

  @Authenticated()
  @Patch('preferences')
  updatePreferences(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<UserPreferences> {
    return this.profile.updatePreferences(
      principal,
      parseBody(preferencesBody, body),
      originOf(request, this.config).ip,
    )
  }
}
