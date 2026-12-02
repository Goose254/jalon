// -- Imports bibliothèques --
import { HttpException, HttpStatus } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import { API_PER_ADDRESS, API_PER_TOKEN, API_WINDOW_MS } from './rate-limit.constants.js'
import type { RateHit, RateLimitService } from './rate-limit.service.js'

/** Portée de la limite par adresse, commune à tous les jetons porteurs : une adresse ne la contourne pas en changeant de genre de jeton. */
const PER_ADDRESS = 'api-address'

/** Un 429 avec `Retry-After`, en secondes entières. */
export const tooManyRequests = (retryAfterMs: number, response: Response): HttpException => {
  response.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))))

  return new HttpException(
    { statusCode: HttpStatus.TOO_MANY_REQUESTS },
    HttpStatus.TOO_MANY_REQUESTS,
  )
}

const announce = (response: Response, hit: RateHit): void => {
  response.setHeader('RateLimit-Limit', String(hit.limit))
  response.setHeader('RateLimit-Remaining', String(hit.remaining))
  response.setHeader('RateLimit-Reset', String(Math.ceil(hit.resetMs / 1000)))
}

/**
 * Compte une requête admise par porteur (jeton ou connexion) puis par adresse ; l'état le plus serré est celui que les
 * en-têtes `RateLimit` annoncent. Au-delà de l'une des deux limites, 429.
 */
export const admitBearer = async (
  limits: RateLimitService,
  bearer: { scope: string; id: string },
  address: string,
  response: Response,
): Promise<void> => {
  const byBearer = await limits.hit(bearer.scope, bearer.id, API_PER_TOKEN, API_WINDOW_MS)
  const byAddress = await limits.hit(PER_ADDRESS, address, API_PER_ADDRESS, API_WINDOW_MS)
  const tightest = byAddress.remaining < byBearer.remaining ? byAddress : byBearer
  announce(response, tightest)
  if (!byBearer.allowed || !byAddress.allowed) {
    throw tooManyRequests(byBearer.allowed ? byAddress.resetMs : byBearer.resetMs, response)
  }
}
