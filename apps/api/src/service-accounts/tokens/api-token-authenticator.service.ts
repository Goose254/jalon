// -- Imports bibliothèques --
import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { bearerOf, isApiToken } from './api-token.format.js'
import { ApiTokenRepo } from './api-token.repo.js'
import { toNarrowing } from './token-narrowing.js'
import { narrowRequest } from '../../authz/narrowing.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { hashToken, safeEqual } from '../../crypto/token.js'
import {
  API_AUTH_FAILURES_PER_ADDRESS,
  API_PER_ADDRESS,
  API_PER_TOKEN,
  API_WINDOW_MS,
  RATE_WINDOW_MS,
} from '../../rate-limit/rate-limit.constants.js'
import { RateLimitService } from '../../rate-limit/rate-limit.service.js'
import type { RateHit } from '../../rate-limit/rate-limit.service.js'
import { clientAddress } from '../../security/client-address.js'
import type { PrincipalRequest } from '../../security/principal.js'
import { ValkeyService } from '../../valkey/valkey.service.js'

/** Au plus une écriture de la dernière utilisation par jeton et par minute. */
const LAST_USED_KEY = 'jalon:api-token-use:'
const LAST_USED_EVERY_S = 60

const FAILURES = 'api-auth-fail'
const PER_TOKEN = 'api-token'
const PER_ADDRESS = 'api-address'

const tooMany = (retryAfterMs: number, response: Response): HttpException => {
  response.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))))

  return new HttpException(
    { statusCode: HttpStatus.TOO_MANY_REQUESTS },
    HttpStatus.TOO_MANY_REQUESTS,
  )
}

/**
 * Authentifie une requête de l'API publique : seul `Authorization: Bearer <jeton>` compte. Un jeton mal formé est
 * refusé avant toute lecture en base ; un jeton inconnu, révoqué, expiré ou d'un compte désactivé reçoit la même 401.
 * Les échecs sont comptés par adresse et, la limite atteinte, plus rien n'est examiné depuis cette adresse. Une
 * requête admise est comptée par jeton et par adresse. Le principal est le compte de service ; la restriction du
 * jeton est posée sur la requête et l'évaluateur de droits l'applique à chaque contrôle.
 */
@Injectable()
export class ApiTokenAuthenticator {
  private readonly logger = new Logger(ApiTokenAuthenticator.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'TRUSTED_PROXY_HOPS'>,
    private readonly tokens: ApiTokenRepo,
    private readonly limits: RateLimitService,
    private readonly valkey: ValkeyService,
  ) {}

  async authenticate(request: Request, response: Response): Promise<void> {
    const address = clientAddress(request, this.config.TRUSTED_PROXY_HOPS) ?? 'unknown'
    if (await this.limits.reached(FAILURES, address, API_AUTH_FAILURES_PER_ADDRESS)) {
      throw tooMany(RATE_WINDOW_MS, response)
    }
    // Sans en-tête, rien n'a été présenté : ce n'est pas une tentative, elle n'entre pas dans la limite des échecs.
    if (request.headers.authorization === undefined) {
      throw new UnauthorizedException()
    }
    const token = bearerOf(request.headers.authorization)
    if (token === null || !isApiToken(token)) {
      return this.refuse(address)
    }
    const hash = hashToken(token)
    const found = await this.tokens.findByHash(hash)
    if (
      found === null ||
      !safeEqual(found.tokenHash, hash) ||
      found.revokedAt !== null ||
      found.expiresAt.getTime() <= Date.now() ||
      !found.accountActive ||
      found.narrowing === undefined
    ) {
      return this.refuse(address)
    }
    this.announce(response, await this.admit(found.id, address, response))
    await this.noteUse(found.id, address)
    narrowRequest(toNarrowing(found.serviceAccountId, found.narrowing))
    const authenticated: PrincipalRequest = request
    authenticated.principal = {
      userId: found.serviceAccountId,
      sessionId: '',
      isInstanceAdmin: false,
      tokenId: found.id,
    }
  }

  private async refuse(address: string): Promise<never> {
    await this.limits.hit(FAILURES, address, API_AUTH_FAILURES_PER_ADDRESS, RATE_WINDOW_MS)

    throw new UnauthorizedException()
  }

  /** Compte la requête par jeton puis par adresse ; l'état le plus serré est celui que les en-têtes annoncent. */
  private async admit(tokenId: string, address: string, response: Response): Promise<RateHit> {
    const byToken = await this.limits.hit(PER_TOKEN, tokenId, API_PER_TOKEN, API_WINDOW_MS)
    const byAddress = await this.limits.hit(PER_ADDRESS, address, API_PER_ADDRESS, API_WINDOW_MS)
    const tightest = byAddress.remaining < byToken.remaining ? byAddress : byToken
    if (!byToken.allowed || !byAddress.allowed) {
      this.announce(response, tightest)
      throw tooMany(byToken.allowed ? byAddress.resetMs : byToken.resetMs, response)
    }

    return tightest
  }

  private announce(response: Response, hit: RateHit): void {
    response.setHeader('RateLimit-Limit', String(hit.limit))
    response.setHeader('RateLimit-Remaining', String(hit.remaining))
    response.setHeader('RateLimit-Reset', String(Math.ceil(hit.resetMs / 1000)))
  }

  /** Écrit la dernière utilisation si elle n'a pas été écrite depuis une minute ; une erreur ici ne refuse pas la requête. */
  private async noteUse(tokenId: string, address: string): Promise<void> {
    try {
      const first = await this.valkey.client.set(
        `${LAST_USED_KEY}${tokenId}`,
        '1',
        'EX',
        LAST_USED_EVERY_S,
        'NX',
      )
      if (first === 'OK') {
        await this.tokens.touchUsed(tokenId, address === 'unknown' ? null : address, new Date())
      }
    } catch (error) {
      this.logger.warn(
        `Dernière utilisation du jeton non écrite : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }
}
