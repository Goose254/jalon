// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { IdentityOutcome, LinkedIdentity } from '@/types/account/identity.types'

const identitySchema = z.object({
  linked: z
    .object({ provider: z.literal('gitlab'), username: z.string(), linkedAt: z.string() })
    .nullable(),
})

/** Adresse du fournisseur : seulement du http(s), jamais un autre schéma. */
const providerUrlSchema = z.object({
  url: z.string().refine((value: string): boolean => /^https?:\/\//i.test(value)),
})

/** Valeurs du paramètre `sso` du retour sur la page du compte : un ensemble fermé. */
const OUTCOMES: ReadonlyMap<string, IdentityOutcome> = new Map<string, IdentityOutcome>([
  ['lie', 'linked'],
  ['pris', 'taken'],
  ['adresse', 'unverified'],
  ['indisponible', 'unavailable'],
  ['echec', 'failed'],
  ['confirme', 'reauthenticated'],
  ['confirmation-refusee', 'reauthFailed'],
])

/** Lit GET /api/account/identity : l'identité rattachée, ou null. */
export const parseIdentity = (payload: unknown): LinkedIdentity | null =>
  identitySchema.parse(payload).linked

/** Lit la réponse de POST /api/account/identity/link : l'adresse où envoyer le navigateur. */
export const parseProviderUrl = (payload: unknown): string => providerUrlSchema.parse(payload).url

/** Lit le paramètre `sso` ; toute autre valeur est ignorée. */
export const parseIdentityOutcome = (value: string | null): IdentityOutcome | null =>
  value === null ? null : (OUTCOMES.get(value) ?? null)
