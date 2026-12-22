// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import {
  ISSUE_PRIORITIES,
  RECURRENCE_OUTCOMES,
  RECURRENCE_PROBLEMS,
  RECURRENCE_REASONS,
  recurrenceAssigneeSchema,
  storedRecurrenceScheduleSchema,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type {
  CreatedTicket,
  Recurrence,
  RecurrenceRun,
} from '@/types/recurrences/recurrences.types'

const issueSchema = z.object({ key: z.string(), number: z.number() })

const runSchema = z.object({
  id: z.string(),
  at: z.string(),
  occurrence: z.string().nullable(),
  outcome: z.enum(RECURRENCE_OUTCOMES),
  reason: z.enum(RECURRENCE_REASONS).nullable(),
  issue: issueSchema.nullable(),
})

const recurrenceSchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  typeId: z.string(),
  title: z.string(),
  description: documentSchema.nullable(),
  priority: z.enum(ISSUE_PRIORITIES),
  labels: z.array(z.string()),
  assignee: recurrenceAssigneeSchema,
  assigneeUser: userRefSchema.nullable(),
  dueDays: z.number().nullable(),
  schedule: storedRecurrenceScheduleSchema,
  waitForPrevious: z.boolean(),
  nextRunAt: z.string().nullable(),
  occurrences: z.number(),
  pausedAt: z.string().nullable(),
  problems: z.array(z.enum(RECURRENCE_PROBLEMS)),
  lastRun: runSchema.nullable(),
})

/** Lit une récurrence (création, modification, activation). */
export const parseRecurrence = (payload: unknown): Recurrence => recurrenceSchema.parse(payload)

/** Lit GET /api/projects/:projectId/recurrences. */
export const parseRecurrences = (payload: unknown): Recurrence[] =>
  z.object({ recurrences: z.array(recurrenceSchema) }).parse(payload).recurrences

/** Lit GET /api/projects/:projectId/recurrences/:recurrenceId/runs. */
export const parseRecurrenceRuns = (payload: unknown): RecurrenceRun[] =>
  z.object({ runs: z.array(runSchema) }).parse(payload).runs

/** Lit la réponse d'une création à la demande. */
export const parseCreatedTicket = (payload: unknown): CreatedTicket =>
  z.object({ issue: issueSchema }).parse(payload).issue
