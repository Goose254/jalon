// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { AuditPage } from '@/types/admin/audit.types'

const auditPageSchema = z.object({
  events: z.array(
    z.object({
      id: z.string(),
      createdAt: z.string(),
      action: z.string(),
      targetType: z.string().nullable(),
      targetId: z.string().nullable(),
      data: z.unknown(),
      ip: z.string().nullable(),
      actor: z
        .object({
          id: z.string(),
          displayName: z.string(),
          email: z.string(),
          kind: z.enum(['person', 'service_account', 'guest']).optional(),
        })
        .nullable(),
    }),
  ),
  nextCursor: z.string().nullable(),
})

/** Lit GET /api/admin/audit-events : une page du journal. */
export const parseAuditPage = (payload: unknown): AuditPage => auditPageSchema.parse(payload)
