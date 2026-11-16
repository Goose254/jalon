// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ChallengeScope } from './passkey.types.js'
import { hashToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Durée de vie d'un défi WebAuthn. */
export const CHALLENGE_MS = 5 * 60 * 1000

/** Clé Valkey : l'étendue et l'empreinte de l'identifiant (état en attente ou session) auquel le défi est lié. */
const challengeKey = (scope: ChallengeScope, bindingId: string): string =>
  `jalon:webauthn-challenge:${scope}:${hashToken(bindingId)}`

/**
 * Défis WebAuthn en cours, liés à un état en attente ou à une session. Un défi se lit en le retirant
 * (GETDEL) : il ne sert qu'une fois, même sous deux requêtes simultanées, et un nouveau défi remplace
 * le précédent.
 */
@Injectable()
export class PasskeyChallengeService {
  constructor(private readonly valkey: ValkeyService) {}

  async put(scope: ChallengeScope, bindingId: string, challenge: string): Promise<void> {
    await this.valkey.client.set(challengeKey(scope, bindingId), challenge, 'PX', CHALLENGE_MS)
  }

  /** Retire et renvoie le défi, ou `null` s'il n'y en a pas ou plus. */
  take(scope: ChallengeScope, bindingId: string): Promise<string | null> {
    return this.valkey.client.getdel(challengeKey(scope, bindingId))
  }
}
