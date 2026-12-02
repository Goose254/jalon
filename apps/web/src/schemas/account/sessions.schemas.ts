// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { AccountSession, RevokedSessions } from '@/types/account/sessions.types'

const sessionsSchema = z.object({
  sessions: z.array(
    z.object({
      ref: z.string(),
      userAgent: z.string().nullable(),
      ip: z.string().nullable(),
      lastSeenAt: z.string(),
      current: z.boolean(),
    }),
  ),
})

const revokedSchema = z.object({ revoked: z.number(), revokedAssistants: z.number() })

/** Lit GET /api/account/sessions : la liste des sessions ouvertes. */
export const parseSessions = (payload: unknown): AccountSession[] =>
  sessionsSchema.parse(payload).sessions

/** Lit la réponse de POST /api/account/sessions/revoke-others. */
export const parseRevokedSessions = (payload: unknown): RevokedSessions =>
  revokedSchema.parse(payload)
