// -- Imports bibliothèques --
import { ISSUE_PRIORITIES, SPRINT_STATES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { statusRef } from '@/schemas/issues/issues.schemas'
import type { PlanningIssue } from '@/types/planning/planning.types'

const userRef = z.object({
  id: z.string(),
  displayName: z.string(),
  kind: z.enum(['person', 'service_account']).optional(),
})

export const sprintRef = z.object({
  id: z.string(),
  name: z.string(),
  state: z.enum(SPRINT_STATES),
})

/** Ticket du tableau et du backlog : les champs d'une carte ou d'une ligne, le reste est ignoré. */
export const planningIssueSchema = z.object({
  id: z.string(),
  key: z.string(),
  number: z.number(),
  projectId: z.string(),
  type: z.object({
    id: z.string(),
    name: z.string(),
    icon: z.string(),
    color: z.string(),
    isEpic: z.boolean(),
    isSubtask: z.boolean().default(false),
  }),
  status: statusRef,
  priority: z.enum(ISSUE_PRIORITIES),
  title: z.string(),
  assignee: userRef.nullable(),
  parent: z
    .object({ id: z.string(), key: z.string(), number: z.number(), title: z.string() })
    .nullable(),
  labels: z.array(z.string()),
  version: z.number(),
  rank: z.string(),
  points: z.number().nullable(),
  sprint: sprintRef.nullable(),
  subtaskCount: z.number().default(0),
  subtaskDone: z.number().default(0),
})

/** Lit un ticket servi par le déplacement ou le classement. */
export const parsePlanningIssue = (payload: unknown): PlanningIssue =>
  planningIssueSchema.parse(payload) as PlanningIssue
