// -- Imports bibliothèques --
import { DATE_FORMATS } from '@jalon/shared'
import type { InstanceInfo } from '@jalon/shared'
import { z } from 'zod'

const instanceSchema = z.union([
  z.object({ configured: z.literal(false) }),
  z.object({
    configured: z.literal(true),
    name: z.string().min(1),
    timezone: z.string().min(1),
    dateFormat: z.enum(DATE_FORMATS),
  }),
])

/** Lit GET /api/instance ; refuse un corps inattendu. */
export const parseInstance = (payload: unknown): InstanceInfo => instanceSchema.parse(payload)
