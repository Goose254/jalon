// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { ConnectionRepo } from './connection.repo.js'
import { ConnectionService } from './connection.service.js'
import { noStore, sendOAuthError } from './oauth-errors.js'
import { ACCESS_TOKEN, REFRESH_TOKEN } from './oauth-token.format.js'
import { OAUTH_WINDOW_MS, REVOKE_PER_ADDRESS } from './oauth.constants.js'
import type { TokenForm } from './token.service.js'
import { originOf } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { hashToken, safeEqual } from '../crypto/token.js'
import { RateLimitService } from '../rate-limit/rate-limit.service.js'
import { rateSubjectOf } from '../security/client-address.js'

/**
 * Révocation par le client (RFC 7009) : un jeton d'accès ou de rafraîchissement présenté avec l'identifiant du client
 * qui l'a reçu révoque toute la connexion. La réponse est 200 pour un jeton inconnu, déjà révoqué ou d'un autre client :
 * elle ne dit rien d'un jeton qu'on ne détient pas.
 */
@Injectable()
export class RevocationEndpoint {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly connections: ConnectionRepo,
    private readonly revocations: ConnectionService,
    private readonly limits: RateLimitService,
  ) {}

  async handle(form: TokenForm | null, request: Request, response: Response): Promise<void> {
    const ip = originOf(request, this.config).ip
    if (
      !(await this.limits.allow(
        'oauth-revoke',
        rateSubjectOf(ip),
        REVOKE_PER_ADDRESS,
        OAUTH_WINDOW_MS,
      ))
    ) {
      return sendOAuthError(response, 429, 'temporarily_unavailable')
    }
    const token = form?.['token']
    const clientId = form?.['client_id']
    if (
      form === null ||
      token === undefined ||
      clientId === undefined ||
      !request.is('application/x-www-form-urlencoded')
    ) {
      return sendOAuthError(response, 400, 'invalid_request')
    }
    if (request.headers.authorization !== undefined || form['client_secret'] !== undefined) {
      return sendOAuthError(response, 400, 'invalid_client')
    }
    const kind = ACCESS_TOKEN.matches(token)
      ? 'access'
      : REFRESH_TOKEN.matches(token)
        ? 'refresh'
        : null
    if (kind !== null) {
      const hash = hashToken(token)
      const found = await this.connections.findToken(hash, kind)
      if (
        found !== null &&
        safeEqual(found.tokenHash, hash) &&
        found.connection.clientId === clientId
      ) {
        await this.revocations.revokeById(found.connection.id, {
          actorId: null,
          reason: 'client',
          ip,
        })
      }
    }
    noStore(response)
    response.status(200).end()
  }
}
