// -- Imports bibliothèques --
import { ACTIVITY_KINDS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type { ActivityPage } from '@/types/overview/activity.types'

const activityPage = z.object({
  events: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(ACTIVITY_KINDS),
      at: z.string(),
      actor: z
        .object({ id: z.string(), displayName: z.string(), avatar: avatarSchema.optional() })
        .nullable(),
      project: z.object({ id: z.string(), key: z.string(), name: z.string() }),
      issue: z.object({ key: z.string(), number: z.number(), title: z.string() }).nullable(),
      page: z.object({ id: z.string(), title: z.string(), spaceKey: z.string() }).nullable(),
      detail: z.object({
        from: z.string().nullable(),
        to: z.string().nullable(),
        name: z.string().nullable(),
        excerpt: z.string().nullable(),
      }),
    }),
  ),
  nextCursor: z.string().nullable(),
})

export const parseActivityPage = (data: unknown): ActivityPage => activityPage.parse(data)
