// -- Imports bibliothèques --
import {
  ISSUE_PRIORITIES,
  ISSUE_TITLE_MAX,
  RECURRENCE_DUE_DAYS_MAX,
  RECURRENCE_NAME_MAX,
  recurrenceAssigneeSchema,
  recurrenceScheduleSchema,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { issueDescription, issueLabels } from '../issues/issue.schemas.js'

const fields = {
  name: z.string().trim().min(1).max(RECURRENCE_NAME_MAX),
  typeId: z.uuid(),
  title: z.string().trim().min(1).max(ISSUE_TITLE_MAX),
  description: issueDescription.nullable(),
  priority: z.enum(ISSUE_PRIORITIES),
  labels: issueLabels,
  assignee: recurrenceAssigneeSchema,
  dueDays: z.int().min(0).max(RECURRENCE_DUE_DAYS_MAX).nullable(),
  schedule: recurrenceScheduleSchema,
  waitForPrevious: z.boolean(),
}

export const createRecurrenceBody = z
  .object({
    name: fields.name,
    typeId: fields.typeId,
    title: fields.title,
    schedule: fields.schedule,
    description: fields.description.optional(),
    priority: fields.priority.optional(),
    labels: fields.labels.optional(),
    assignee: fields.assignee.optional(),
    dueDays: fields.dueDays.optional(),
    waitForPrevious: fields.waitForPrevious.optional(),
    enabled: z.boolean().optional(),
  })
  .strict()

export const updateRecurrenceBody = z
  .object(fields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const recurrenceEnabledBody = z.object({ enabled: z.boolean() }).strict()

export type CreateRecurrenceBody = z.infer<typeof createRecurrenceBody>
export type UpdateRecurrenceBody = z.infer<typeof updateRecurrenceBody>
