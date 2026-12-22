// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type {
  NotificationPage,
  NotificationPreferences,
} from '@/types/notifications/notifications.types'

const sourceSchema = z.discriminatedUnion('system', [
  z.object({
    system: z.literal('gitlab'),
    toStatus: z.string(),
    mergeRequest: z.object({ iid: z.number(), title: z.string(), repository: z.string() }),
  }),
  z.object({
    system: z.literal('automation'),
    rule: z.object({ id: z.string(), name: z.string() }),
  }),
  z.object({
    system: z.literal('recurrence'),
    recurrence: z.object({ id: z.string(), name: z.string() }),
  }),
])

const notificationSchema = z.object({
  id: z.string(),
  kind: z.enum(['assigned', 'mentioned', 'comment', 'status_changed', 'automation']),
  issue: z.object({
    key: z.string(),
    title: z.string(),
    projectId: z.string(),
    number: z.number(),
  }),
  actor: userRefSchema.nullable(),
  source: sourceSchema.optional(),
  createdAt: z.string(),
  read: z.boolean(),
})

const channelSchema = z.object({ inApp: z.boolean(), email: z.boolean() })

const preferencesSchema = z.object({
  kinds: z.object({
    assigned: channelSchema,
    mentioned: channelSchema,
    comment: channelSchema,
    status_changed: channelSchema,
    page_mentioned: channelSchema,
    automation: channelSchema,
  }),
  digest: z.boolean(),
})

/** Lit GET /notifications. */
export const parseNotificationPage = (payload: unknown): NotificationPage =>
  z
    .object({ notifications: z.array(notificationSchema), nextCursor: z.string().nullable() })
    .parse(payload)

/** Lit GET /notifications/unread-count. */
export const parseUnreadCount = (payload: unknown): number =>
  z.object({ count: z.number().int().min(0) }).parse(payload).count

/** Lit GET et PATCH /account/notifications. */
export const parsePreferences = (payload: unknown): NotificationPreferences =>
  preferencesSchema.parse(payload)
