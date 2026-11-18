// -- Imports bibliothèques --
import { z } from 'zod'

export const SEARCH_MIN_LENGTH = 2
export const SEARCH_MAX_LENGTH = 200
export const SEARCH_RESULTS_MAX = 50

/** `project` se répète pour limiter la recherche à ces projets ; un projet illisible est ignoré sans bruit. */
export const searchQuery = z
  .object({
    q: z
      .string()
      .trim()
      .min(SEARCH_MIN_LENGTH)
      .max(SEARCH_MAX_LENGTH)
      .regex(/^[^\0]+$/),
    project: z
      .union([z.uuid().transform((id) => [id]), z.array(z.uuid()).min(1).max(50)])
      .optional(),
    /** `issue` (par défaut) : les tickets seuls ; `page` : les pages seules ; `all` : les deux, classés ensemble. */
    kind: z.enum(['issue', 'page', 'all']).default('issue'),
  })
  .strict()
