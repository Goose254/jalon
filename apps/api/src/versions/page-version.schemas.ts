// -- Imports bibliothèques --
import { z } from 'zod'

const label = z.string().trim().min(1).max(100)

export const versionsQuery = z.object({
  cursor: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
})

export const createVersionBody = z.strictObject({ label: label.optional() })

export const labelVersionBody = z.strictObject({ label: label.nullable() })
