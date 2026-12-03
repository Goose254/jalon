// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { OIDC_TRANSACTION_MS } from './oidc.constants.js'
import type { NewOidcTransaction, OidcTransaction } from './oidc.types.js'
import { generateToken, hashToken, isToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const KEY_PREFIX = 'jalon:oidc:'

const transactionSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(1),
  invitationToken: z.string().nullable(),
  // Les transactions déjà en vol avant l'ajout du rattachement n'ont pas ce champ : ce sont des connexions.
  link: z
    .object({
      userId: z.string().min(1),
      sessionRef: z.string().min(1),
      // Les transactions de rattachement déjà en vol n'ont pas ce champ.
      purpose: z.enum(['link', 'reauth']).default('link'),
    })
    .nullable()
    .default(null),
  createdAt: z.number().int(),
})

/** Clé Valkey : l'empreinte de l'identifiant, jamais l'identifiant lui-même. */
const transactionKey = (id: string): string => `${KEY_PREFIX}${hashToken(id)}`

/**
 * Transactions de connexion par le fournisseur, dans Valkey, liées au cookie d'état intermédiaire.
 * Une transaction n'est lisible qu'une fois : la lecture la détruit, si bien qu'un retour rejoué
 * échoue avant tout échange de code.
 */
@Injectable()
export class OidcTransactionService {
  constructor(private readonly valkey: ValkeyService) {}

  /** Enregistre la transaction et renvoie son identifiant, destiné au cookie. */
  async create(input: NewOidcTransaction, now: number = Date.now()): Promise<string> {
    const id = generateToken()
    const data: OidcTransaction = { ...input, createdAt: now }
    await this.valkey.client.set(
      transactionKey(id),
      JSON.stringify(data),
      'PX',
      OIDC_TRANSACTION_MS,
    )

    return id
  }

  /** Lit et détruit la transaction d'un seul geste ; `null` si elle est absente, expirée ou illisible. */
  async consume(id: string, now: number = Date.now()): Promise<OidcTransaction | null> {
    if (!isToken(id)) {
      return null
    }
    const raw = await this.valkey.client.getdel(transactionKey(id))
    const data = parse(raw)

    return data !== null && data.createdAt + OIDC_TRANSACTION_MS > now ? data : null
  }
}

const parse = (raw: string | null): OidcTransaction | null => {
  if (raw === null) {
    return null
  }
  try {
    const result = transactionSchema.safeParse(JSON.parse(raw))

    return result.success ? result.data : null
  } catch {
    return null
  }
}

/** Défi PKCE (méthode S256) du vérificateur : SHA-256 en base64url, sans remplissage. */
export const pkceChallenge = (codeVerifier: string): string =>
  createHash('sha256').update(codeVerifier).digest('base64url')
