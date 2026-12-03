// -- Imports bibliothèques --
import { Controller, Get, Inject, NotFoundException, Query, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { AuthThrottleService } from './auth-throttle.service.js'
import { OidcLoginService } from './oidc-login.service.js'
import type { OidcOutcome } from './oidc-outcome.js'
import { originOf } from './request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { isToken } from '../crypto/token.js'
import { OidcProviderService } from '../oidc/oidc-provider.service.js'
import { clearPendingCookie, readPendingId, setPendingCookie } from '../pending/pending-cookie.js'
import { Public } from '../security/route-markers.js'
import { readSessionId } from '../session/session-cookie.js'
import { SettingsService } from '../settings/settings.service.js'

export type AuthMethodsResponse = {
  password: true
  gitlab: boolean
  /** Libellé du bouton de la connexion unique. */
  ssoLabel: string
}

/** Chemins de l'application où le retour aboutit : fixes, jamais fournis par la requête. */
const DESTINATIONS: Record<OidcOutcome, string> = {
  success: '/',
  request: '/connexion?sso=demande',
  refused: '/connexion?sso=refuse',
  unavailable: '/connexion?sso=indisponible',
  unverified: '/connexion?sso=adresse',
  request_refused: '/connexion?sso=demande-refusee',
  deactivated: '/connexion?sso=desactive',
  linked: '/compte/securite?sso=lie',
  link_taken: '/compte/securite?sso=pris',
  link_unavailable: '/compte/securite?sso=indisponible',
  link_unverified: '/compte/securite?sso=adresse',
  link_refused: '/compte/securite?sso=echec',
  reauthenticated: '/compte/securite?sso=confirme',
  reauth_unavailable: '/compte/securite?sso=indisponible',
  reauth_unverified: '/compte/securite?sso=adresse',
  reauth_refused: '/compte/securite?sso=confirmation-refusee',
}

/** Connexion par le fournisseur d'identité OpenID Connect ; sans configuration, ces routes répondent 404. */
@Controller('auth')
export class OidcController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly provider: OidcProviderService,
    private readonly login: OidcLoginService,
    private readonly throttle: AuthThrottleService,
    private readonly settings: SettingsService,
  ) {}

  /** Méthodes de connexion offertes, pour que la page de connexion sache quoi proposer. */
  @Public('EXP-05')
  @Get('methods')
  async methods(): Promise<AuthMethodsResponse> {
    return {
      password: true,
      gitlab: await this.provider.isEnabled(),
      ssoLabel: (await this.settings.value('oidc.buttonLabel')) ?? 'GitLab',
    }
  }

  /** Départ : pose la transaction puis envoie le navigateur vers la page d'autorisation du fournisseur. */
  @Public('EXP-05')
  @Get('oidc/start')
  async start(
    @Query('invitation') invitation: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.requireEnabled()
    const origin = originOf(request, this.config)
    await this.throttle.oidcRoute(origin.ip)

    const started = await this.login.start(isToken(invitation) ? invitation : null, origin)
    if (started === null) {
      response.redirect(302, this.destination('unavailable'))

      return
    }
    setPendingCookie(response, this.config, started.transactionId)
    response.redirect(302, started.url.href)
  }

  /** Retour du fournisseur (navigation de premier niveau, donc GET) : décide puis redirige. */
  @Public('EXP-05')
  @Get('oidc/callback')
  async callback(@Req() request: Request, @Res() response: Response): Promise<void> {
    await this.requireEnabled()
    const origin = originOf(request, this.config)
    const transactionId = readPendingId(request, this.config)
    let outcome: OidcOutcome = 'refused'
    try {
      await this.throttle.oidcRoute(origin.ip)
      outcome = await this.login.finish(
        response,
        new URL(request.originalUrl, this.config.APP_ORIGIN).searchParams,
        transactionId,
        readSessionId(request, this.config),
        origin,
      )
    } catch {
      // Limite atteinte ou Valkey indisponible : même issue que tout autre refus.
    }
    if (outcome !== 'success') {
      clearPendingCookie(response, this.config)
    }
    response.redirect(302, this.destination(outcome))
  }

  private async requireEnabled(): Promise<void> {
    if (!(await this.provider.isEnabled())) {
      throw new NotFoundException()
    }
  }

  private destination(outcome: OidcOutcome): string {
    return `${this.config.APP_ORIGIN}${DESTINATIONS[outcome]}`
  }
}
