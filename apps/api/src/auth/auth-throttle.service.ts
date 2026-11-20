// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PendingService } from '../pending/pending.service.js'
import {
  INVITATION_PER_ADDRESS,
  OIDC_PER_ADDRESS,
  PASSWORD_PER_ACCOUNT,
  PASSWORD_PER_ADDRESS,
  RATE_WINDOW_MS,
  SECOND_FACTOR_ATTEMPTS,
  SETUP_PER_ADDRESS,
} from '../rate-limit/rate-limit.constants.js'
import { RateLimitService, tooManyAttempts } from '../rate-limit/rate-limit.service.js'

/** Une adresse absente (socket fermée) partage un seul compteur : la limite reste appliquée. */
const addressSubject = (ip: string | null): string => ip ?? 'inconnue'

/**
 * Applique les limites propres aux routes d'authentification. Tout refus lève la même 429, quelle que
 * soit la limite atteinte ; une panne de Valkey lève une 503 (voir RateLimitService).
 */
@Injectable()
export class AuthThrottleService {
  constructor(
    private readonly limits: RateLimitService,
    private readonly pending: PendingService,
  ) {}

  /** Routes d'invitation et d'enrôlement : requêtes par adresse. */
  async invitationRoute(ip: string | null): Promise<void> {
    if (
      !(await this.limits.allow(
        'invitation-ip',
        addressSubject(ip),
        INVITATION_PER_ADDRESS,
        RATE_WINDOW_MS,
      ))
    ) {
      throw tooManyAttempts()
    }
  }

  /** Routes de l'installation : requêtes par adresse, comptées avant la lecture du jeton. */
  async setupRoute(ip: string | null): Promise<void> {
    if (
      !(await this.limits.allow('setup-ip', addressSubject(ip), SETUP_PER_ADDRESS, RATE_WINDOW_MS))
    ) {
      throw tooManyAttempts()
    }
  }

  /** Départ et retour de la connexion par le fournisseur : requêtes par adresse. */
  async oidcRoute(ip: string | null): Promise<void> {
    if (
      !(await this.limits.allow('oidc-ip', addressSubject(ip), OIDC_PER_ADDRESS, RATE_WINDOW_MS))
    ) {
      throw tooManyAttempts()
    }
  }

  /** Étape du mot de passe : verrou du compte, puis fenêtres par adresse et par compte (toutes deux comptées). */
  async passwordStep(ip: string | null, account: string): Promise<void> {
    if (await this.limits.isLocked(account)) {
      throw tooManyAttempts()
    }
    const addressOk = await this.limits.allow(
      'password-ip',
      addressSubject(ip),
      PASSWORD_PER_ADDRESS,
      RATE_WINDOW_MS,
    )
    const accountOk = await this.limits.allow(
      'password-account',
      account,
      PASSWORD_PER_ACCOUNT,
      RATE_WINDOW_MS,
    )
    if (!addressOk || !accountOk) {
      throw tooManyAttempts()
    }
  }

  /**
   * Compte un essai de code pour cet état en attente. Au-delà de la limite l'état est détruit : il faut
   * repasser par le mot de passe, lui-même limité.
   */
  async secondFactorAttempt(pendingId: string): Promise<void> {
    if (!(await this.limits.allow('pending', pendingId, SECOND_FACTOR_ATTEMPTS, RATE_WINDOW_MS))) {
      await this.pending.destroy(pendingId)
      throw tooManyAttempts()
    }
  }

  recordFailure(account: string): Promise<void> {
    return this.limits.recordFailure(account)
  }

  /** À appeler seulement quand la connexion est menée jusqu'au bout (second facteur accepté). */
  resetFailures(account: string): Promise<void> {
    return this.limits.resetFailures(account)
  }
}
