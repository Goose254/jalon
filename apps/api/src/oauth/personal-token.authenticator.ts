// -- Imports bibliothèques --
import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { toConnectionNarrowing } from './connection-narrowing.js'
import { ConnectionRepo, isLive } from './connection.repo.js'
import { ACCESS_TOKEN } from './oauth-token.format.js'
import { mcpResourceOf, personalEnabled } from './oauth-urls.js'
import { narrowRequest } from '../authz/narrowing.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { hashToken, safeEqual } from '../crypto/token.js'
import { admitBearer } from '../rate-limit/bearer-admission.js'
import {
  API_AUTH_FAILURES_PER_ADDRESS,
  RATE_WINDOW_MS,
} from '../rate-limit/rate-limit.constants.js'
import { RateLimitService } from '../rate-limit/rate-limit.service.js'
import type { PrincipalRequest } from '../security/principal.js'
import { BEARER_FAILURES } from '../service-accounts/tokens/api-token-authenticator.service.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Au plus une écriture de la dernière utilisation par connexion et par minute. */
const LAST_USED_KEY = 'jalon:oauth-connection-use:'
const LAST_USED_EVERY_S = 60

const PER_CONNECTION = 'oauth-connection'

/**
 * Authentifie un jeton d'accès de connexion sur `/api/mcp`, et nulle part ailleurs. Un jeton mal formé, inconnu, échu,
 * d'une connexion révoquée ou échue, d'une personne qui n'est plus active, ou délivré pour une autre ressource reçoit la
 * même 401, comptée dans les échecs de l'adresse. Le principal est la personne ; la restriction de la connexion (clés
 * des outils, lecture seule, projets et espaces choisis) est posée sur la requête et l'évaluateur l'applique partout.
 */
@Injectable()
export class PersonalTokenAuthenticator {
  private readonly logger = new Logger(PersonalTokenAuthenticator.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly connections: ConnectionRepo,
    private readonly limits: RateLimitService,
    private readonly valkey: ValkeyService,
  ) {}

  /** Authentifie la requête ; l'appelant a déjà vérifié la limite des échecs et lu le jeton de l'en-tête. */
  async authenticate(
    token: string,
    request: Request,
    response: Response,
    address: string,
  ): Promise<void> {
    if (!personalEnabled(this.config) || !ACCESS_TOKEN.matches(token)) {
      return this.refuse(address)
    }
    const hash = hashToken(token)
    const found = await this.connections.findToken(hash, 'access')
    const now = new Date()
    if (
      found === null ||
      !safeEqual(found.tokenHash, hash) ||
      found.expiresAt.getTime() <= now.getTime() ||
      !isLive(found.connection, now) ||
      found.connection.resource !== mcpResourceOf(this.config)
    ) {
      return this.refuse(address)
    }
    const connection = found.connection
    const limits = connection.limits
    if (limits === undefined) {
      return this.refuse(address)
    }
    await admitBearer(this.limits, { scope: PER_CONNECTION, id: connection.id }, address, response)
    await this.noteUse(connection.id, address)
    narrowRequest(
      toConnectionNarrowing(connection.id, connection.userId, connection.access, limits),
    )
    const authenticated: PrincipalRequest = request
    authenticated.principal = {
      userId: connection.userId,
      sessionId: '',
      isInstanceAdmin: false,
      connection: {
        id: connection.id,
        clientId: connection.clientId,
        clientName: connection.clientName,
        access: connection.access,
      },
    }
  }

  private async refuse(address: string): Promise<never> {
    await this.limits.hit(BEARER_FAILURES, address, API_AUTH_FAILURES_PER_ADDRESS, RATE_WINDOW_MS)

    throw new UnauthorizedException()
  }

  /** Écrit la dernière utilisation si elle n'a pas été écrite depuis une minute ; une erreur ici ne refuse pas la requête. */
  private async noteUse(connectionId: string, address: string): Promise<void> {
    try {
      const first = await this.valkey.client.set(
        `${LAST_USED_KEY}${connectionId}`,
        '1',
        'EX',
        LAST_USED_EVERY_S,
        'NX',
      )
      if (first === 'OK') {
        await this.connections.touchUsed(
          connectionId,
          address === 'unknown' ? null : address,
          new Date(),
        )
      }
    } catch (error) {
      this.logger.warn(
        `Dernière utilisation de la connexion non écrite : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }
}
