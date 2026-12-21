// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type { ProjectOverview } from '@/types/overview/projectOverview.types'

const category = z.enum(ISSUE_STATUS_CATEGORIES)

const totals = z.object({
  issues: z.number(),
  points: z.number(),
  doneIssues: z.number(),
  donePoints: z.number(),
})

const overviewSchema = z.object({
  today: z.string(),
  sprintsEnabled: z.boolean(),
  statuses: z.array(z.object({ id: z.string(), name: z.string(), category, count: z.number() })),
  categories: z.object({ todo: z.number(), in_progress: z.number(), done: z.number() }),
  sprint: z
    .object({
      id: z.string(),
      name: z.string(),
      startDate: z.string().nullable(),
      endDate: z.string().nullable(),
      daysLeft: z.number().nullable(),
      totals,
    })
    .nullable(),
  due: z.object({
    overdue: z.number(),
    soon: z.number(),
    issues: z.array(
      z.object({
        id: z.string(),
        key: z.string(),
        number: z.number(),
        title: z.string(),
        dueDate: z.string(),
        overdue: z.boolean(),
        status: z.object({ id: z.string(), name: z.string(), category }),
      }),
    ),
  }),
  stalled: z.object({
    days: z.number(),
    before: z.string(),
    count: z.number(),
    issues: z.array(
      z.object({
        id: z.string(),
        key: z.string(),
        number: z.number(),
        title: z.string(),
        updatedAt: z.string(),
        status: z.object({ id: z.string(), name: z.string(), category }),
        assignee: z.string().nullable(),
      }),
    ),
  }),
  version: z
    .object({
      id: z.string(),
      name: z.string(),
      releaseDate: z.string().nullable(),
      totals,
    })
    .nullable(),
  workload: z.object({
    assignees: z.array(z.object({ assignee: userRefSchema, count: z.number() })),
    unassigned: z.number(),
    others: z.number(),
  }),
})

export const parseProjectOverview = (data: unknown): ProjectOverview => overviewSchema.parse(data)
