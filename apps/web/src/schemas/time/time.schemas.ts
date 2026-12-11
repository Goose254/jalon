// -- Imports bibliothèques --
import { TIME_REPORT_GROUPS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type { TicketTime, TimeReport, WorkLog } from '@/types/time/time.types'

const figures = z.object({
  estimateMinutes: z.number().nullable(),
  loggedMinutes: z.number(),
  remainingMinutes: z.number().nullable(),
})

const workLogSchema = z.object({
  id: z.string(),
  author: userRefSchema.nullable(),
  workedOn: z.string(),
  minutes: z.number(),
  note: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  editable: z.boolean(),
})

const ticketTimeSchema = z.object({
  own: figures,
  subtasks: figures.extend({ count: z.number() }).nullable(),
  total: figures,
  scope: z.enum(['all', 'own']),
  entries: z.array(workLogSchema),
  today: z.string(),
})

const reportTicket = z.object({ number: z.number(), key: z.string(), title: z.string() })

const timeReportSchema = z.object({
  from: z.string(),
  to: z.string(),
  group: z.enum(TIME_REPORT_GROUPS),
  scope: z.enum(['all', 'own']),
  totalMinutes: z.number(),
  rows: z.array(
    z.object({
      key: z.string(),
      minutes: z.number(),
      estimateMinutes: z.number().nullable().optional(),
      person: userRefSchema.nullable().optional(),
      ticket: reportTicket.optional(),
      epic: reportTicket.nullable().optional(),
      week: z.string().optional(),
    }),
  ),
})

/** Lit GET /api/projects/:projectId/issues/:number/time (et la réponse de l'estimation). */
export const parseTicketTime = (payload: unknown): TicketTime =>
  ticketTimeSchema.parse(payload) as TicketTime

/** Lit une saisie créée ou modifiée. */
export const parseWorkLog = (payload: unknown): WorkLog => workLogSchema.parse(payload) as WorkLog

/** Lit GET /api/projects/:projectId/reports/time. */
export const parseTimeReport = (payload: unknown): TimeReport =>
  timeReportSchema.parse(payload) as TimeReport
