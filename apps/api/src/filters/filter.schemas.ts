// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { issueFilterSchema } from '../issues/issue-filter.js'

export const FILTER_NAME_MAX = 100
/** Nombre de filtres qu'un compte peut posséder. */
export const FILTERS_PER_OWNER_MAX = 200

const name = z.string().trim().min(1).max(FILTER_NAME_MAX)

export const listFiltersQuery = z.object({ project: z.uuid().optional() }).strict()

/** `query` est jugé deux fois : par ce schéma pour sa forme, puis par le service pour les champs du projet. */
export const createFilterBody = z
  .object({
    name,
    projectId: z.uuid().nullable(),
    query: issueFilterSchema,
    shared: z.boolean().default(false),
  })
  .strict()
  .refine((body) => !body.shared || body.projectId !== null)

/** Au moins un champ ; le projet d'un filtre ne change pas. */
export const updateFilterBody = z
  .object({ name, query: issueFilterSchema, shared: z.boolean() })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)
