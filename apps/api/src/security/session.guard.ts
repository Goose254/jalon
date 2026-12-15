// -- Imports bibliothèques --
import { HttpException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { GuestOnlyException } from './guest-only.exception.js'
import { isMcpRoute } from './mcp-route.js'
import type { PrincipalRequest } from './principal.js'
import { guestSurfaceOf, resolveMarker } from './route-markers.js'
import { isV1Route } from './v1-route.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserService } from '../identity/user.service.js'
import { McpBearerAuthenticator } from '../oauth/mcp-bearer.authenticator.js'
import {
  GUEST_REQUESTS_PER_ACCOUNT,
  GUEST_REQUESTS_WINDOW_MS,
} from '../rate-limit/rate-limit.constants.js'
import { RateLimitService, tooManyAttempts } from '../rate-limit/rate-limit.service.js'
import { ApiTokenAuthenticator } from '../service-accounts/tokens/api-token-authenticator.service.js'
import { readSessionId } from '../session/session-cookie.js'
import { SessionService } from '../session/session.service.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

/**
 * Deuxième garde global : sans session valable, toute requête est refusée en 401, sauf sur les routes
 * `@Public` et `@Internal`. Cookie absent ou mal formé, session inconnue ou expirée, compte absent ou
 * non actif, panne de Valkey ou de la base : le résultat est toujours un 401, jamais un passage.
 * Une session acceptée voit son échéance d'inactivité repoussée et le principal est posé sur la requête. Une route
 * de l'API publique et la route du serveur MCP n'acceptent que le jeton de l'en-tête `Authorization` : le cookie n'y
 * authentifie jamais, et le jeton n'authentifie nulle part ailleurs. Le jeton d'une connexion d'assistant n'ouvre que
 * le serveur MCP : l'API publique ne connaît que les jetons de compte de service.
 *
 * Un invité n'a de session valable que si l'instance accepte des invités, et sa session n'atteint que les routes
 * marquées `@GuestAllowed` : partout ailleurs, il est refusé en 403 avant le marqueur de la route, quel qu'il soit. Sa
 * surface est aussi limitée en débit, par compte.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly logger = new Logger(SessionGuard.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly sessions: SessionService,
    private readonly users: UserService,
    private readonly tokens: ApiTokenAuthenticator,
    private readonly mcpTokens: McpBearerAuthenticator,
    private readonly guestSwitch: GuestSwitchService,
    private readonly limits: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      if (context.getType() !== 'http') {
        throw new UnauthorizedException()
      }
      const http = context.switchToHttp()
      if (isV1Route(context)) {
        await this.tokens.authenticate(http.getRequest<Request>(), http.getResponse<Response>())

        return true
      }
      if (isMcpRoute(context)) {
        await this.mcpTokens.authenticate(http.getRequest<Request>(), http.getResponse<Response>())

        return true
      }
      const marker = resolveMarker(context.getHandler())
      if (marker?.kind === 'public' || marker?.kind === 'internal') {
        return true
      }
      if (
        await this.attachPrincipal(http.getRequest<Request>(), guestSurfaceOf(context.getHandler()))
      ) {
        return true
      }
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() !== 401) {
        throw error
      }
      // Un refus d'authentification est un événement ordinaire. Pour une autre erreur seul le message est journalisé :
      // une erreur de Valkey ne doit pas emporter d'identifiant.
      if (!(error instanceof UnauthorizedException)) {
        this.logger.error(error instanceof Error ? error.message : 'erreur inattendue')
      }
    }

    throw new UnauthorizedException()
  }

  private async attachPrincipal(request: Request, guestSurface: string | null): Promise<boolean> {
    const id = readSessionId(request, this.config)
    if (id === null) {
      return false
    }
    const session = await this.sessions.read(id)
    if (session === null) {
      return false
    }
    const user = await this.users.findSignInById(session.userId)
    if (user === null || user.status !== 'active') {
      return false
    }
    const guest = user.kind === 'guest'
    // Le genre du compte et la marque de la session vont ensemble : une session d'invité ne sert qu'à un invité.
    if (guest !== (session.guest === true)) {
      return false
    }
    if (guest) {
      if (session.method !== 'local' || !(await this.guestSwitch.enabled())) {
        return false
      }
      // Le motif dit à l'interface de quitter l'espace des membres pour celui des invités ; il ne nomme pas la route.
      if (guestSurface === null) {
        throw new GuestOnlyException()
      }
      if (
        !(await this.limits.allow(
          'guest',
          user.id,
          GUEST_REQUESTS_PER_ACCOUNT,
          GUEST_REQUESTS_WINDOW_MS,
        ))
      ) {
        throw tooManyAttempts()
      }
    }
    await this.sessions.touch(session)
    const authenticated: PrincipalRequest = request
    authenticated.principal = {
      userId: user.id,
      sessionId: session.id,
      isInstanceAdmin: user.isInstanceAdmin,
      ...(guest ? { guest: true } : {}),
    }

    return true
  }
}
