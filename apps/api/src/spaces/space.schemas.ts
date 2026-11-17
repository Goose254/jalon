// -- Imports bibliothèques --
import { SPACE_KEY_PATTERN } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(120)
const description = z.string().max(4000)

export const createSpaceBody = z
  .object({ key: z.string().regex(SPACE_KEY_PATTERN), name, description: description.optional() })
  .strict()

/** Réglages modifiables : la clé n'en fait pas partie, et un corps vide est refusé. */
export const updateSpaceBody = z
  .object({ name: name.optional(), description: description.optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const listSpacesQuery = z.object({
  archived: z.enum(['true', 'false', 'all']).default('false'),
})
