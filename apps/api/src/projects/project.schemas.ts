// -- Imports bibliothèques --
import { PROJECT_KEY_PATTERN, projectEntryTabSchema } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(120)
const description = z.string().max(4000)
const category = z.string().trim().min(1).max(60).nullable()

export const createProjectBody = z
  .object({
    key: z.string().regex(PROJECT_KEY_PATTERN),
    name,
    description: description.optional(),
    category: category.optional(),
    leadId: z.uuid().optional(),
  })
  .strict()

/** Réglages modifiables : la clé du projet n'en fait pas partie, et un corps vide est refusé. */
export const updateProjectBody = z
  .object({
    name: name.optional(),
    description: description.optional(),
    category: category.optional(),
    leadId: z.uuid().nullable().optional(),
    entryTab: projectEntryTabSchema.optional(),
    timeTrackingEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const listProjectsQuery = z.object({
  archived: z.enum(['true', 'false', 'all']).default('false'),
})

export const principalBody = z.object({
  principalType: z.enum(['user', 'group']),
  principalId: z.uuid(),
  role: z.string().min(1).max(80),
})

export const roleBody = z.object({ role: z.string().min(1).max(80) })

export const peopleQuery = z.object({ q: z.string().trim().min(1).max(100).optional() })
