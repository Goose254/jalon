// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { UserRef } from '../../identity/user-ref.js'

/** Instant au format ISO 8601, en UTC. */
export const dateTime = z.iso.datetime().describe('ISO 8601 instant, UTC.')

/** Date seule, `AAAA-MM-JJ`. */
export const dateOnly = z.iso.date().describe('ISO 8601 date.')

/** `null` quand la date est absente, sinon l'instant ISO. */
export const isoOrNull = (date: Date | null): string | null =>
  date === null ? null : date.toISOString()

/** Qui a fait quelque chose : une personne, un compte de service ou un invité, désigné par son nom. */
export const actorSchema = z
  .object({
    id: z.uuid(),
    displayName: z.string(),
    kind: z
      .enum(['person', 'service_account', 'guest'])
      .describe('`service_account` for an application, `guest` for an outside guest account.'),
  })
  .meta({ id: 'Actor', description: 'A person, a service account or a guest.' })

export type ActorDto = z.infer<typeof actorSchema>

/** Une référence à un compte, telle que les vues internes la portent. */
export const toActor = (ref: UserRef | null): ActorDto | null =>
  ref === null ? null : { id: ref.id, displayName: ref.displayName, kind: ref.kind }

/** Un document de texte riche : l'arbre JSON de l'éditeur, valide ou refusé en entier. */
export const documentJson = z
  .record(z.string(), z.unknown())
  .meta({ type: 'object', description: 'Rich text document (editor JSON).' })

/** Le corps d'erreur uniforme de l'API publique. */
export const errorSchema = z
  .object({
    error: z.object({
      status: z.number().int(),
      reason: z.string().describe('Stable code, for example `not_found` or `stale`.'),
      message: z.string(),
    }),
  })
  .meta({ id: 'Error', description: 'Uniform error body.' })
