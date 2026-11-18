// -- Imports bibliothèques --
import { WEBHOOK_EVENTS, WEBHOOK_NAME_MAX, WEBHOOK_URL_MAX } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(WEBHOOK_NAME_MAX)
const url = z.string().trim().min(1).max(WEBHOOK_URL_MAX)
const events = z
  .array(z.enum(WEBHOOK_EVENTS))
  .min(1)
  .max(WEBHOOK_EVENTS.length)
  .transform((list) => [...new Set(list)])

export const createWebhookBody = z
  .object({ name, url, events, enabled: z.boolean().optional() })
  .strict()

export const updateWebhookBody = z
  .object({ name, url, events, enabled: z.boolean() })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type CreateWebhookBody = z.infer<typeof createWebhookBody>
export type UpdateWebhookBody = z.infer<typeof updateWebhookBody>
