// -- Imports bibliothèques --
import { NOTIFICATION_PREFERENCE_KINDS } from '@jalon/shared'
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

const channelBody = z.object({ inApp: z.boolean(), email: z.boolean() }).partial().strict()

/** Au moins un changement : un événement (un canal ou les deux) ou le résumé ; un corps vide est refusé. */
export const preferencesBody = z
  .object({
    kinds: z
      .object(
        Object.fromEntries(
          NOTIFICATION_PREFERENCE_KINDS.map((kind) => [kind, channelBody.optional()]),
        ),
      )
      .strict()
      .optional(),
    digest: z.boolean().optional(),
  })
  .strict()
  .refine((body) => body.digest !== undefined || Object.keys(body.kinds ?? {}).length > 0)

export type PreferencesBody = z.infer<typeof preferencesBody>
