// -- Imports bibliothèques --
import { PLANNING_TEXT_MAX, VERSION_NAME_MAX, VERSION_RELEASE_TREATMENTS } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(VERSION_NAME_MAX)
const description = z.string().trim().max(PLANNING_TEXT_MAX)
const day = z.iso.date()

export const createVersionBody = z
  .object({
    name,
    description: description.optional(),
    startDate: day.nullable().optional(),
    releaseDate: day.nullable().optional(),
  })
  .strict()

export const updateVersionBody = z
  .object({ name, description, startDate: day.nullable(), releaseDate: day.nullable() })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

/**
 * Livrer une version : la date (aujourd'hui sans elle), et ce qu'on fait des tickets non terminés. `move` demande la
 * version de destination, les autres traitements n'en veulent pas.
 */
export const releaseVersionBody = z
  .object({
    releaseDate: day.optional(),
    unfinished: z.enum(VERSION_RELEASE_TREATMENTS).optional(),
    moveToVersionId: z.uuid().optional(),
  })
  .strict()
  .refine((body) => (body.unfinished === 'move') === (body.moveToVersionId !== undefined))

export const VERSION_PAGE_DEFAULT = 50
export const VERSION_PAGE_MAX = 100

export const versionIssuesQuery = z.object({
  cursor: z.string().min(1).max(300).optional(),
  limit: z.coerce.number().int().min(1).max(VERSION_PAGE_MAX).default(VERSION_PAGE_DEFAULT),
})

export type CreateVersionBody = z.infer<typeof createVersionBody>
export type UpdateVersionBody = z.infer<typeof updateVersionBody>
export type ReleaseVersionBody = z.infer<typeof releaseVersionBody>
