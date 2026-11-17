// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(60)
const token = z.string().regex(/^[a-z][a-z0-9-]{0,29}$/)
const roleIds = z
  .array(z.uuid())
  .max(50)
  .transform((ids) => [...new Set(ids)])

const nonEmpty = (body: object): boolean => Object.keys(body).length > 0

export const createTypeBody = z
  .object({ name, icon: token.optional(), color: token.optional(), isEpic: z.boolean().optional() })
  .strict()

export const updateTypeBody = createTypeBody.partial().strict().refine(nonEmpty)

const statusFields = {
  name,
  category: z.enum(ISSUE_STATUS_CATEGORIES),
  position: z.number().int().min(0).max(1000),
}

export const createStatusBody = z
  .object({ name, category: statusFields.category, position: statusFields.position.optional() })
  .strict()

export const updateStatusBody = z.object(statusFields).partial().strict().refine(nonEmpty)

/** Statut de destination des tickets d'un statut supprimé. */
export const deleteStatusQuery = z.object({ moveTo: z.uuid().optional() })

export const createTransitionBody = z
  .object({
    name,
    fromStatusId: z.uuid().nullable(),
    toStatusId: z.uuid(),
    roleIds: roleIds.default([]),
  })
  .strict()

export const updateTransitionBody = z
  .object({
    name,
    fromStatusId: z.uuid().nullable(),
    toStatusId: z.uuid(),
    roleIds,
  })
  .partial()
  .strict()
  .refine(nonEmpty)
