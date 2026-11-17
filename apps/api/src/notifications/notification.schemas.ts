// -- Imports bibliothèques --
import { z } from 'zod'

export const NOTIFICATION_PAGE_DEFAULT = 30
export const NOTIFICATION_PAGE_MAX = 100

export const notificationsQuery = z
  .object({
    unread: z.enum(['true', 'false']).default('false'),
    cursor: z.string().min(1).max(200).optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(NOTIFICATION_PAGE_MAX)
      .default(NOTIFICATION_PAGE_DEFAULT),
  })
  .strict()

/** Au moins une préférence : un corps vide est refusé. */
export const preferencesBody = z
  .object({ emailOnAssignment: z.boolean(), emailOnMention: z.boolean() })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)
