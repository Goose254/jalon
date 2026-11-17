// -- Imports bibliothèques --
import { z } from 'zod'

/** Tickets servis au plus par page et par groupe du backlog. */
export const BACKLOG_PAGE_MAX = 100

/** Un groupe (un sprint, ou `backlog`) et sa position pour poursuivre sa lecture ; sans `group`, la première page de chaque groupe. */
export const backlogQuery = z
  .object({
    group: z.union([z.uuid(), z.literal('backlog')]).optional(),
    cursor: z.string().min(1).max(300).optional(),
    limit: z.coerce.number().int().min(1).max(BACKLOG_PAGE_MAX).default(BACKLOG_PAGE_MAX),
  })
  .strict()
  .refine((query) => query.cursor === undefined || query.group !== undefined)

export type BacklogQuery = z.infer<typeof backlogQuery>
