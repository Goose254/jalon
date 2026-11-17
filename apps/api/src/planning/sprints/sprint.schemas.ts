// -- Imports bibliothèques --
import { PLANNING_TEXT_MAX, SPRINT_NAME_MAX } from '@jalon/shared'
import { z } from 'zod'

const name = z.string().trim().min(1).max(SPRINT_NAME_MAX)
const goal = z.string().trim().max(PLANNING_TEXT_MAX)
const day = z.iso.date()

/** La fin vient après le début quand les deux dates sont données. */
const endsAfterStart = (body: { startDate?: string | null; endDate?: string | null }): boolean =>
  body.startDate == null || body.endDate == null || body.endDate > body.startDate

export const createSprintBody = z
  .object({
    name,
    goal: goal.optional(),
    startDate: day.nullable().optional(),
    endDate: day.nullable().optional(),
  })
  .strict()
  .refine(endsAfterStart)

export const updateSprintBody = z
  .object({ name, goal, startDate: day.nullable(), endDate: day.nullable() })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)
  .refine(endsAfterStart)

/** Démarrer demande les deux dates, la fin après le début. */
export const startSprintBody = z
  .object({ startDate: day, endDate: day })
  .strict()
  .refine(endsAfterStart)

/** Destination des tickets non terminés : le backlog, ou un sprint planifié du projet. */
export const completeSprintBody = z
  .object({ moveTo: z.union([z.literal('backlog'), z.uuid()]).default('backlog') })
  .strict()

export const sprintOrderBody = z.object({ ids: z.array(z.uuid()).max(500) }).strict()

export const sprintIssuesBody = z.object({ issueIds: z.array(z.uuid()).min(1).max(100) }).strict()

export const sprintsEnabledBody = z.object({ enabled: z.boolean() }).strict()

export type CreateSprintBody = z.infer<typeof createSprintBody>
export type UpdateSprintBody = z.infer<typeof updateSprintBody>
export type StartSprintBody = z.infer<typeof startSprintBody>
export type CompleteSprintBody = z.infer<typeof completeSprintBody>
