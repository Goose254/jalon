// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { AccessRequest } from '@/types/admin/requests.types'

const accessRequestSchema = z.object({
  id: z.string(),
  provider: z.string(),
  email: z.string(),
  name: z.string(),
  username: z.string().nullable(),
  status: z.enum(['pending', 'approved', 'refused']),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  decidedBy: z.object({ id: z.string(), displayName: z.string() }).nullable(),
  existingAccount: z
    .object({
      id: z.string(),
      displayName: z.string(),
      status: z.enum(['invited', 'active', 'deactivated']),
      linkable: z.boolean(),
    })
    .nullable()
    .default(null),
})

const accessRequestsSchema = z.object({ requests: z.array(accessRequestSchema) })

/** Lit une demande d'accès. */
export const parseAccessRequest = (payload: unknown): AccessRequest =>
  accessRequestSchema.parse(payload)

/** Lit GET /api/admin/access-requests : la liste des demandes. */
export const parseAccessRequests = (payload: unknown): AccessRequest[] =>
  accessRequestsSchema.parse(payload).requests
