// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { AccountPasskey } from '@/types/account/passkeys.types'

const passkeysSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    createdAt: z.string(),
    lastUsedAt: z.string().nullable(),
  }),
)

/** Lit GET /api/account/passkeys : la liste des clés d'accès. */
export const parsePasskeys = (payload: unknown): AccountPasskey[] => passkeysSchema.parse(payload)
