// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { planningIssueSchema } from '@/schemas/planning/planning.schemas'
import { sprintSchema } from '@/schemas/planning/sprints.schemas'
import type { Backlog } from '@/types/planning/backlog.types'
import type { Board } from '@/types/planning/board.types'

const boardColumn = z.object({
  status: z.object({
    id: z.string(),
    name: z.string(),
    category: z.enum(ISSUE_STATUS_CATEGORIES),
    position: z.number(),
    wipLimit: z.number().nullable().default(null),
  }),
  issues: z.array(planningIssueSchema),
  total: z.number(),
  points: z.number(),
  beyond: z.number(),
  wipCount: z.number().default(0),
  older: z.number().default(0),
})

const backlogGroup = z.object({
  id: z.string().nullable(),
  kind: z.enum(['sprint', 'backlog']),
  sprint: sprintSchema.nullable(),
  issues: z.array(planningIssueSchema),
  total: z.number(),
  points: z.number(),
  nextCursor: z.string().nullable(),
})

/** Lit GET /board. */
export const parseBoard = (payload: unknown): Board =>
  z
    .object({
      sprintsEnabled: z.boolean(),
      wipLimitsBlocking: z.boolean().default(false),
      doneWindowDays: z.number().default(14),
      doneBefore: z.string().default(''),
      sprint: sprintSchema.nullable(),
      columns: z.array(boardColumn),
    })
    .parse(payload) as Board

/** Lit GET /backlog. */
export const parseBacklog = (payload: unknown): Backlog =>
  z.object({ sprintsEnabled: z.boolean(), groups: z.array(backlogGroup) }).parse(payload) as Backlog

/** Lit GET /issues/:number/transitions, réduit aux statuts que les mouvements permettent d'atteindre. */
export const parseTargetStatusIds = (payload: unknown): string[] =>
  z
    .object({ transitions: z.array(z.object({ toStatus: z.object({ id: z.string() }) })) })
    .parse(payload)
    .transitions.map((transition: { toStatus: { id: string } }): string => transition.toStatus.id)
