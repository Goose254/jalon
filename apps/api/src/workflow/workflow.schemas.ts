// -- Imports bibliothèques --
import { AUTO_ARCHIVE_DAYS, ISSUE_STATUS_CATEGORIES, WIP_LIMIT_MAX } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(60)
const token = z.string().regex(/^[a-z][a-z0-9-]{0,29}$/)
const roleIds = z
  .array(z.uuid())
  .max(50)
  .transform((ids) => [...new Set(ids)])

const nonEmpty = (body: object): boolean => Object.keys(body).length > 0

export const createTypeBody = z
  .object({
    name,
    icon: token.optional(),
    color: token.optional(),
    isEpic: z.boolean().optional(),
    isSubtask: z.boolean().optional(),
  })
  .strict()
  .refine((body) => !(body.isEpic === true && body.isSubtask === true))

export const updateTypeBody = z
  .object({
    name,
    icon: token,
    color: token,
    isEpic: z.boolean(),
    isSubtask: z.boolean(),
  })
  .partial()
  .strict()
  .refine(nonEmpty)

const statusFields = {
  name,
  category: z.enum(ISSUE_STATUS_CATEGORIES),
  position: z.number().int().min(0).max(1000),
}

export const createStatusBody = z
  .object({ name, category: statusFields.category, position: statusFields.position.optional() })
  .strict()

export const updateStatusBody = z
  .object({ ...statusFields, wipLimit: z.number().int().min(1).max(WIP_LIMIT_MAX).nullable() })
  .partial()
  .strict()
  .refine(nonEmpty)

/** Les limites d'en-cours refusent un déplacement (vrai), ou le signalent seulement (faux). */
export const wipBlockingBody = z.object({ blocking: z.boolean() }).strict()

/** Jours après lesquels un ticket terminé s'archive seul ; `null` pour ne jamais archiver. */
export const autoArchiveBody = z
  .object({
    days: z
      .number()
      .nullable()
      .refine((days) => days === null || (AUTO_ARCHIVE_DAYS as readonly number[]).includes(days)),
  })
  .strict()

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
