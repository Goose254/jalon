// -- Imports bibliothèques --
import { ACTIVITY_KINDS, ACTIVITY_PAGE_DEFAULT, ACTIVITY_PAGE_MAX } from '@jalon/shared'
import { z } from 'zod'

/** Un paramètre répété forme une liste ; une valeur seule en vaut une d'un élément. */
const list = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? [value] : value),
    z.array(item).min(1).max(ACTIVITY_KINDS.length),
  )

/** Filtres du flux : genres (répétables), personne, curseur et taille de page. */
export const activityQuery = z
  .object({
    kind: list(z.enum(ACTIVITY_KINDS)),
    actor: z.uuid(),
    cursor: z.string().max(200),
    limit: z.coerce.number().int().min(1).max(ACTIVITY_PAGE_MAX),
  })
  .partial()
  .strict()
  .transform((query) => ({
    kinds: query.kind,
    actorId: query.actor,
    cursor: query.cursor,
    limit: query.limit ?? ACTIVITY_PAGE_DEFAULT,
  }))

export type ActivityQuery = z.output<typeof activityQuery>
