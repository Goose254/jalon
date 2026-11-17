// -- Imports bibliothèques --
import { PLANNING_TEXT_MAX, SPRINT_NAME_MAX, SPRINT_STATES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { Sprint, SprintList, SprintReport } from '@/types/planning/sprints.types'

export { PLANNING_TEXT_MAX, SPRINT_NAME_MAX }

const totals = z.object({
  issues: z.number(),
  points: z.number(),
  doneIssues: z.number(),
  donePoints: z.number(),
})

export const sprintSchema = z.object({
  id: z.string(),
  name: z.string(),
  goal: z.string(),
  state: z.enum(SPRINT_STATES),
  position: z.number(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  totals,
})

const tally = z.object({ issues: z.number(), points: z.number() })

const reportIssue = z.object({
  issueId: z.string().nullable(),
  key: z.string(),
  title: z.string(),
  points: z.number().nullable(),
  committed: z.boolean(),
  present: z.boolean(),
  done: z.boolean(),
})

/** Lit un sprint. */
export const parseSprint = (payload: unknown): Sprint => sprintSchema.parse(payload)

/** Lit GET /sprints. */
export const parseSprintList = (payload: unknown): SprintList =>
  z.object({ enabled: z.boolean(), sprints: z.array(sprintSchema) }).parse(payload)

/** Lit PUT /sprints/order. */
export const parseSprints = (payload: unknown): Sprint[] =>
  z.object({ sprints: z.array(sprintSchema) }).parse(payload).sprints

/** Lit GET /sprints/:id/report. */
export const parseSprintReport = (payload: unknown): SprintReport =>
  z
    .object({
      sprint: sprintSchema,
      committed: tally,
      completed: tally,
      carriedOver: tally,
      added: tally,
      removed: tally,
      issues: z.array(reportIssue),
      beyond: z.number(),
    })
    .parse(payload)
