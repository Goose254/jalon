// -- Imports bibliothèques --
import { z } from 'zod'

export const createLinkBody = z
  .object({
    connectionId: z.uuid(),
    /** Identifiant numérique du projet GitLab, ou son chemin complet (`groupe/projet`). */
    project: z.string().trim().min(1).max(300),
    syncReleasesIn: z.boolean().optional(),
    syncReleasesOut: z.boolean().optional(),
  })
  .strict()

export const updateLinkBody = z
  .object({
    enabled: z.boolean(),
    syncReleasesIn: z.boolean(),
    syncReleasesOut: z.boolean(),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type CreateLinkBody = z.infer<typeof createLinkBody>
export type UpdateLinkBody = z.infer<typeof updateLinkBody>
