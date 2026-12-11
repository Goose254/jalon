// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES, SPRINT_STATES, VERSION_STATES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { epicColorSchema } from '@/schemas/issues/issues.schemas'
import type { CalendarData } from '@/types/calendar/calendar.types'

const issueSchema = z.object({
  id: z.string(),
  key: z.string(),
  number: z.number(),
  projectId: z.string(),
  title: z.string(),
  type: z.object({
    id: z.string(),
    name: z.string(),
    icon: z.string(),
    color: z.string(),
    isEpic: z.boolean(),
    isSubtask: z.boolean(),
  }),
  status: z.object({ id: z.string(), name: z.string(), category: z.enum(ISSUE_STATUS_CATEGORIES) }),
  dueDate: z.string().nullable(),
  startDate: z.string().nullable(),
  epicColor: epicColorSchema,
  version: z.number(),
  editable: z.boolean(),
})

const sliceSchema = z.object({ total: z.number(), issues: z.array(issueSchema) })

const calendarSchema = sliceSchema.extend({
  from: z.string(),
  to: z.string(),
  today: z.string(),
  undated: sliceSchema,
  sprints: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      state: z.enum(SPRINT_STATES),
      startDate: z.string(),
      endDate: z.string(),
    }),
  ),
  versions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      state: z.enum(VERSION_STATES),
      releaseDate: z.string(),
    }),
  ),
})

export const parseCalendar = (payload: unknown): CalendarData => calendarSchema.parse(payload)
