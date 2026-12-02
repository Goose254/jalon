// -- Imports bibliothèques --
import { randomUUID } from 'node:crypto'

import { Body, Get, HttpCode, Inject, Logger, Post, Query, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { judgeAuthorization, redirectWith } from './authorization-request.js'
import { AuthorizationStore } from './authorization-store.js'
import { ensureBinder } from './binder-cookie.js'
import { judgeRegistration, registrationShape } from './client-registration.js'
import { OAuthClientRepo } from './oauth-client.repo.js'
import { noStore, sendOAuthError } from './oauth-errors.js'
import { issuerOf, mcpResourceOf } from './oauth-urls.js'
import {
  AUTHORIZE_PER_ADDRESS,
  CONSENT_PATH,
  MAX_CLIENTS,
  OAUTH_WINDOW_MS,
  REGISTER_PER_ADDRESS,
  REGISTER_WINDOW_MS,
  TOKEN_FAILURES_PER_ADDRESS,
  TOKEN_PER_ADDRESS,
  TOKEN_PER_CLIENT,
} from './oauth.constants.js'
import type { RedirectPolicy } from './redirect-uri.js'
import { RevocationEndpoint } from './revocation-endpoint.js'
import { TokenService } from './token.service.js'
import type { TokenForm } from './token.service.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { hashToken } from '../crypto/token.js'
import { RateLimitService } from '../rate-limit/rate-limit.service.js'
import { rateSubjectOf } from '../security/client-address.js'
import { OAuthController } from '../security/oauth-route.js'
import { Public } from '../security/route-markers.js'

const TOKEN_FAILURES = 'oauth-token-failure'
const TOKEN_SUCCESSES = 'oauth-token-client'

/** Le formulaire d'une requête : chaque paramètre une chaîne unique, sinon `null` (paramètre répété ou structuré). */
export const readForm = (body: unknown): TokenForm | null => {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return null
  }
  const form: TokenForm = {}
  for (const [name, value] of Object.entries(body as Record<string, unknown>)) {
    if (typeof value !== 'string') {
      return null
    }
    form[name] = value
  }

  return form
}

/** Une erreur OAuth de limite atteinte, avec le délai avant la prochaine fenêtre. */
const sendLimited = (response: Response, resetMs: number): void => {
  response.setHeader('Retry-After', String(Math.max(1, Math.ceil(resetMs / 1000))))
  sendOAuthError(response, 429, 'temporarily_unavailable')
}

/**
 * Points d'entrée du serveur d'autorisation que les clients appellent sans session : l'inscription dynamique,
 * l'autorisation (qui valide la demande puis l'envoie à l'écran de consentement), les jetons et la révocation. Chacun
 * est limité par adresse (une adresse IPv6 par son /64), ne lit aucun cookie de session et ne répond qu'avec les codes
 * d'erreur OAuth.
 */
@OAuthController('oauth')
export class OAuthEndpointsController {
  private readonly logger = new Logger(OAuthEndpointsController.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly clients: OAuthClientRepo,
    private readonly store: AuthorizationStore,
    private readonly tokens: TokenService,
    private readonly revocation: RevocationEndpoint,
    private readonly limits: RateLimitService,
  ) {}

  @Public('EXP-15')
  @Post('register')
  async register(
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const perAddress = await this.limits.hit(
      'oauth-register',
      this.subjectOf(request),
      REGISTER_PER_ADDRESS,
      REGISTER_WINDOW_MS,
    )
    if (!perAddress.allowed) {
      return sendLimited(response, perAddress.resetMs)
    }
    const judged = judgeRegistration(body, this.redirectPolicy())
    if (!judged.ok) {
      // Un assistant qui ne parvient pas à s'inscrire ne laisse aucune trace chez la personne : le motif et la forme
      // de la demande vont au journal, sans le nom déclaré ni les adresses entières.
      this.logger.warn(
        `Inscription refusée (${judged.error}) : ${JSON.stringify(registrationShape(body))}`,
      )

      return sendOAuthError(response, 400, judged.error, judged.description)
    }
    // Plafond commun à toutes les adresses : aucun ensemble d'adresses ne fait tourner les inscriptions sans borne.
    const overall = await this.limits.hit(
      'oauth-register-all',
      'all',
      this.config.MCP_PERSONAL_REGISTRATIONS_PER_HOUR,
      REGISTER_WINDOW_MS,
    )
    if (!overall.allowed) {
      return sendLimited(response, overall.resetMs)
    }
    const created = await this.clients.create(
      {
        clientId: randomUUID(),
        name: judged.name,
        redirectUris: judged.redirectUris,
        refreshAllowed: judged.refreshAllowed,
      },
      MAX_CLIENTS,
    )
    if (created === null) {
      return sendOAuthError(response, 503, 'temporarily_unavailable')
    }
    noStore(response)
    response.status(201).json({
      client_id: created.clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      ...(created.name === null ? {} : { client_name: created.name }),
      redirect_uris: created.redirectUris,
      grant_types: created.refreshAllowed
        ? ['authorization_code', 'refresh_token']
        : ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    })
  }

  /**
   * La demande d'autorisation (navigation du navigateur, donc GET). Rien n'est montré avant que tout soit valide ; la
   * demande est alors gardée côté serveur, liée au navigateur par un témoin, et le navigateur part vers l'écran de
   * consentement avec son seul identifiant. Un client inconnu, une adresse de retour inconnue ou plus permise et un
   * type de réponse invalide mènent à la même page d'erreur de Jalon, jamais au client.
   */
  @Public('EXP-16')
  @Get('authorize')
  async authorize(
    @Query() query: Record<string, unknown>,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    noStore(response)
    if (
      !(await this.admitted('oauth-authorize', request, AUTHORIZE_PER_ADDRESS, OAUTH_WINDOW_MS))
    ) {
      return sendOAuthError(response, 429, 'temporarily_unavailable')
    }
    const clientId = query['client_id']
    const client =
      typeof clientId === 'string' && clientId.length <= 100
        ? await this.clients.findByClientId(clientId)
        : null
    const judged =
      client === null
        ? ({ kind: 'page' } as const)
        : judgeAuthorization(query, client, mcpResourceOf(this.config), this.redirectPolicy())
    if (client === null || judged.kind === 'page') {
      return response.redirect(302, this.consentPage({ erreur: 'demande' }))
    }
    if (judged.kind === 'redirect') {
      return response.redirect(
        302,
        redirectWith(
          judged.target,
          { error: judged.error, state: judged.state },
          issuerOf(this.config),
        ),
      )
    }
    const binder = ensureBinder(request, response, this.config)
    const id = await this.store.saveRequest({
      binderHash: hashToken(binder),
      clientDbId: client.id,
      clientId: client.clientId,
      redirectUri: judged.redirectUri,
      redirectTarget: judged.redirectTarget,
      codeChallenge: judged.codeChallenge,
      resource: mcpResourceOf(this.config),
      state: judged.state,
      offersWrite: judged.offersWrite,
    })
    response.redirect(302, this.consentPage({ demande: id }))
  }

  @Public('EXP-17')
  @Post('token')
  async token(
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const subject = this.subjectOf(request)
    if (
      !(await this.admitted('oauth-token', request, TOKEN_PER_ADDRESS, OAUTH_WINDOW_MS)) ||
      (await this.limits.reached(TOKEN_FAILURES, subject, TOKEN_FAILURES_PER_ADDRESS))
    ) {
      return sendOAuthError(response, 429, 'temporarily_unavailable')
    }
    const form = readForm(body)
    // Un client public ne s'authentifie pas : un secret présenté est refusé, jamais ignoré.
    const refusal =
      form === null || !request.is('application/x-www-form-urlencoded')
        ? 'invalid_request'
        : request.headers.authorization !== undefined || form['client_secret'] !== undefined
          ? 'invalid_client'
          : null
    if (form === null || refusal !== null) {
      await this.countFailure(subject)
      return sendOAuthError(response, 400, refusal ?? 'invalid_request')
    }
    const clientId = form['client_id']
    const client =
      clientId !== undefined && clientId.length <= 100
        ? await this.clients.findByClientId(clientId)
        : null
    // Seules les réussites comptent pour un client : des échecs envoyés en son nom ne le bloquent pas.
    if (
      client !== null &&
      (await this.limits.reached(TOKEN_SUCCESSES, client.clientId, TOKEN_PER_CLIENT))
    ) {
      return sendOAuthError(response, 429, 'temporarily_unavailable')
    }
    const outcome = await this.tokens.exchange(form)
    if (!outcome.ok) {
      await this.countFailure(subject)
      return sendOAuthError(response, outcome.status, outcome.error)
    }
    if (client !== null) {
      await this.limits.allow(TOKEN_SUCCESSES, client.clientId, TOKEN_PER_CLIENT, OAUTH_WINDOW_MS)
    }
    noStore(response)
    response.status(200).json(outcome.body)
  }

  @Public('EXP-18')
  @Post('revoke')
  @HttpCode(200)
  async revoke(
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.revocation.handle(readForm(body), request, response)
  }

  private async admitted(
    scope: string,
    request: Request,
    limit: number,
    windowMs: number,
  ): Promise<boolean> {
    return this.limits.allow(scope, this.subjectOf(request), limit, windowMs)
  }

  private async countFailure(subject: string): Promise<void> {
    await this.limits.allow(TOKEN_FAILURES, subject, TOKEN_FAILURES_PER_ADDRESS, OAUTH_WINDOW_MS)
  }

  private subjectOf(request: Request): string {
    return rateSubjectOf(originOf(request, this.config).ip)
  }

  private redirectPolicy(): RedirectPolicy {
    return { hosts: this.config.MCP_PERSONAL_REDIRECT_HOSTS }
  }

  private consentPage(params: Record<string, string>): string {
    return `${this.config.APP_ORIGIN}${CONSENT_PATH}?${new URLSearchParams(params).toString()}`
  }
}
