// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { RECENT_AUTH_MS } from './session.constants.js'
import { hashToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const KEY_PREFIX = 'jalon:recent-auth:'

const markerSchema = z.object({ at: z.number().int() })

/** Clé Valkey : l'empreinte de l'identifiant de session, jamais l'identifiant lui-même. */
const markerKey = (sessionId: string): string => `${KEY_PREFIX}${hashToken(sessionId)}`

/**
 * Marqueur d'authentification récente d'une session : posé quand la personne vient de prouver sa présence auprès du
 * fournisseur d'identité, valable `RECENT_AUTH_MS`, détruit par l'usage qui le consomme. Il n'a qu'un objet : autoriser
 * un changement sensible du compte. Il vit dans sa propre clé, hors des données de la session : l'activité de la
 * session ne le recrée ni ne le prolonge, et la lecture qui le consomme est atomique.
 */
@Injectable()
export class RecentAuthService {
  constructor(private readonly valkey: ValkeyService) {}

  /** Pose le marqueur pour cette session ; un marqueur déjà présent est remplacé. */
  async mark(sessionId: string, now: number = Date.now()): Promise<void> {
    await this.valkey.client.set(
      markerKey(sessionId),
      JSON.stringify({ at: now }),
      'PX',
      RECENT_AUTH_MS,
    )
  }

  /** Fin de validité du marqueur (millisecondes depuis l'époque), ou `null` quand il est absent ou expiré. */
  async until(sessionId: string, now: number = Date.now()): Promise<number | null> {
    const marker = parse(await this.valkey.client.get(markerKey(sessionId)))

    return marker !== null && marker.at + RECENT_AUTH_MS > now ? marker.at + RECENT_AUTH_MS : null
  }

  /** Lit et détruit le marqueur d'un seul geste ; vrai quand il était valable. */
  async consume(sessionId: string, now: number = Date.now()): Promise<boolean> {
    const marker = parse(await this.valkey.client.getdel(markerKey(sessionId)))

    return marker !== null && marker.at + RECENT_AUTH_MS > now
  }
}

const parse = (raw: string | null): { at: number } | null => {
  if (raw === null) {
    return null
  }
  try {
    const result = markerSchema.safeParse(JSON.parse(raw))

    return result.success ? result.data : null
  } catch {
    return null
  }
}
