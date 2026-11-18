// -- Imports bibliothèques --
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { BACKOFF_BASE_MS, BACKOFF_MAX_MS, FAILURE_MEMORY_MS } from './rate-limit.constants.js'
import { hashToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const PREFIX = 'jalon:rl:'

/** Refus de limite : le même statut et le même corps, quelle que soit la limite atteinte. */
export const tooManyAttempts = (): HttpException =>
  new HttpException(
    { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Trop de tentatives.' },
    HttpStatus.TOO_MANY_REQUESTS,
  )

/** Résultat de `hit` : l'admission et l'état de la fenêtre. */
export type RateHit = { allowed: boolean; limit: number; remaining: number; resetMs: number }

const unavailable = (): HttpException =>
  new HttpException(
    { statusCode: HttpStatus.SERVICE_UNAVAILABLE, message: 'Service indisponible.' },
    HttpStatus.SERVICE_UNAVAILABLE,
  )

/**
 * Limites de débit sur Valkey : fenêtres fixes et verrou de compte à délai exponentiel. Les sujets
 * (adresse, courriel, état en attente) ne figurent dans les clés que sous forme d'empreinte. Toute
 * panne de Valkey refuse la requête (503) : une limite qu'on ne peut pas compter ne laisse rien passer.
 */
@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name)

  constructor(private readonly valkey: ValkeyService) {}

  /** Compte une tentative dans la fenêtre ; vrai tant que le total ne dépasse pas la limite. */
  async allow(scope: string, subject: string, limit: number, windowMs: number): Promise<boolean> {
    const key = `${PREFIX}${scope}:${hashToken(subject)}`
    const count = await this.guarded(async () => {
      const results = await this.valkey.client.multi().incr(key).pexpire(key, windowMs, 'NX').exec()
      const counted = results?.[0]
      if (counted === undefined || counted[0] !== null || typeof counted[1] !== 'number') {
        throw new Error('Réponse inattendue du compteur')
      }

      return counted[1]
    })

    return count <= limit
  }

  /**
   * Compte une requête dans la fenêtre et rend de quoi renseigner les en-têtes `RateLimit` : si elle est admise,
   * ce qu'il reste de la limite et les millisecondes avant la remise à zéro de la fenêtre.
   */
  async hit(scope: string, subject: string, limit: number, windowMs: number): Promise<RateHit> {
    const key = `${PREFIX}${scope}:${hashToken(subject)}`
    const [count, remainingMs] = await this.guarded(async () => {
      const results = await this.valkey.client
        .multi()
        .incr(key)
        .pexpire(key, windowMs, 'NX')
        .pttl(key)
        .exec()
      const counted = results?.[0]
      const ttl = results?.[2]
      if (
        counted === undefined ||
        counted[0] !== null ||
        typeof counted[1] !== 'number' ||
        ttl === undefined ||
        typeof ttl[1] !== 'number'
      ) {
        throw new Error('Réponse inattendue du compteur')
      }

      return [counted[1], ttl[1] > 0 ? ttl[1] : windowMs] as const
    })

    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetMs: remainingMs,
    }
  }

  /** Vrai quand le sujet a déjà atteint la limite de la fenêtre en cours, sans compter une tentative de plus. */
  async reached(scope: string, subject: string, limit: number): Promise<boolean> {
    const key = `${PREFIX}${scope}:${hashToken(subject)}`
    const raw = await this.guarded(() => this.valkey.client.get(key))

    return raw !== null && Number(raw) >= limit
  }

  /** Vrai tant que le verrou du compte est posé. */
  async isLocked(account: string): Promise<boolean> {
    return this.guarded(async () => (await this.valkey.client.exists(this.lockKey(account))) === 1)
  }

  /** Note un échec et pose un verrou dont la durée double à chaque échec consécutif. */
  async recordFailure(account: string): Promise<void> {
    await this.guarded(async () => {
      const failures = await this.valkey.client.incr(this.failureKey(account))
      const delay = Math.min(BACKOFF_BASE_MS * 2 ** Math.min(failures - 1, 20), BACKOFF_MAX_MS)
      await this.valkey.client
        .multi()
        .pexpire(this.failureKey(account), FAILURE_MEMORY_MS)
        .set(this.lockKey(account), '1', 'PX', delay)
        .exec()
    })
  }

  /** Efface les échecs et le verrou du compte ; réservé à une connexion menée jusqu'au bout. */
  async resetFailures(account: string): Promise<void> {
    await this.guarded(() =>
      this.valkey.client.del(this.failureKey(account), this.lockKey(account)),
    )
  }

  private failureKey(account: string): string {
    return `${PREFIX}fail:${hashToken(account)}`
  }

  private lockKey(account: string): string {
    return `${PREFIX}lock:${hashToken(account)}`
  }

  private async guarded<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action()
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'erreur inattendue')
      throw unavailable()
    }
  }
}
