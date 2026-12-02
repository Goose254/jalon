// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import {
  AUTHORIZATION_CODE_TTL_S,
  AUTHORIZATION_REQUEST_TTL_S,
  USED_CODE_MEMORY_S,
} from './oauth.constants.js'
import type { CodeGrant, PendingAuthorization } from './oauth.types.js'
import { generateToken, hashToken, isToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const REQUEST_PREFIX = 'jalon:oauth-request:'
const CODE_PREFIX = 'jalon:oauth-code:'
const USED_CODE_PREFIX = 'jalon:oauth-code-used:'

const limitsSchema = z
  .object({ projects: z.array(z.uuid()), spaces: z.array(z.uuid()) })
  .strict()
  .nullable()

const requestSchema = z
  .object({
    id: z.string(),
    binderHash: z.string(),
    clientDbId: z.string(),
    clientId: z.string(),
    redirectUri: z.string(),
    redirectTarget: z.string(),
    codeChallenge: z.string(),
    resource: z.string(),
    state: z.string().nullable(),
    offersWrite: z.boolean(),
  })
  .strict()

const grantSchema = z
  .object({
    userId: z.string(),
    clientDbId: z.string(),
    clientId: z.string(),
    redirectUri: z.string(),
    codeChallenge: z.string(),
    resource: z.string(),
    access: z.enum(['read', 'write']),
    limits: limitsSchema,
  })
  .strict()

const parse = <T>(schema: z.ZodType<T>, raw: string | null): T | null => {
  if (raw === null) {
    return null
  }
  try {
    const result = schema.safeParse(JSON.parse(raw))

    return result.success ? result.data : null
  } catch {
    return null
  }
}

/**
 * Ce que le serveur d'autorisation garde entre deux requêtes, dans Valkey et sous empreinte seulement : les demandes en
 * attente de décision (dix minutes), les codes (une minute, à usage unique) et, le temps de reconnaître un rejeu, le
 * souvenir d'un code déjà échangé et de la connexion qu'il a ouverte.
 */
@Injectable()
export class AuthorizationStore {
  constructor(private readonly valkey: ValkeyService) {}

  /** Garde une demande validée ; rend son identifiant, que l'adresse de l'écran de consentement porte. */
  async saveRequest(request: Omit<PendingAuthorization, 'id'>): Promise<string> {
    const id = generateToken()
    await this.valkey.client.set(
      `${REQUEST_PREFIX}${hashToken(id)}`,
      JSON.stringify({ ...request, id }),
      'EX',
      AUTHORIZATION_REQUEST_TTL_S,
    )

    return id
  }

  /** La demande, si elle vit encore et appartient au navigateur dont le témoin est donné. */
  async readRequest(id: string, binder: string | null): Promise<PendingAuthorization | null> {
    if (!isToken(id) || binder === null) {
      return null
    }
    const request = parse(
      requestSchema,
      await this.valkey.client.get(`${REQUEST_PREFIX}${hashToken(id)}`),
    )

    return request !== null && request.binderHash === hashToken(binder) ? request : null
  }

  /** Consomme la demande : vrai pour un seul appelant, même quand deux décisions arrivent en même temps. */
  async consumeRequest(id: string): Promise<boolean> {
    return (await this.valkey.client.del(`${REQUEST_PREFIX}${hashToken(id)}`)) === 1
  }

  /** Délivre un code pour ce que la personne a choisi ; rend le code, que seule la redirection porte. */
  async issueCode(grant: CodeGrant): Promise<string> {
    const code = generateToken()
    await this.valkey.client.set(
      `${CODE_PREFIX}${hashToken(code)}`,
      JSON.stringify(grant),
      'EX',
      AUTHORIZATION_CODE_TTL_S,
    )

    return code
  }

  /** Prend le code : il disparaît à la première lecture. `null` pour un code inconnu, expiré ou déjà pris. */
  async takeCode(code: string): Promise<CodeGrant | null> {
    if (!isToken(code)) {
      return null
    }

    return parse(grantSchema, await this.valkey.client.getdel(`${CODE_PREFIX}${hashToken(code)}`))
  }

  /** Retient qu'un code a ouvert cette connexion, pour la révoquer si le code revient. */
  async rememberUsedCode(code: string, connectionId: string): Promise<void> {
    await this.valkey.client.set(
      `${USED_CODE_PREFIX}${hashToken(code)}`,
      connectionId,
      'EX',
      USED_CODE_MEMORY_S,
    )
  }

  /** La connexion qu'un code déjà échangé a ouverte, ou `null`. */
  async connectionOfUsedCode(code: string): Promise<string | null> {
    return isToken(code)
      ? this.valkey.client.get(`${USED_CODE_PREFIX}${hashToken(code)}`)
      : Promise.resolve(null)
  }
}
