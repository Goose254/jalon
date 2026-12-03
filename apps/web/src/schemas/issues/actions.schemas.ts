// -- Imports bibliothèques --
import { BULK_OUTCOME_STATUSES, ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { issueSchema } from '@/schemas/issues/issues.schemas'
import type {
  BulkResult,
  CloneResult,
  MovePlan,
  MoveResult,
  SubtasksRefusal,
} from '@/types/issues/actions.types'

const named = z.object({ id: z.string(), name: z.string() })

const movePlan = z.object({
  target: z.object({ id: z.string(), key: z.string(), name: z.string() }),
  types: z.array(
    z.object({
      from: named.extend({ isEpic: z.boolean(), isSubtask: z.boolean() }),
      to: named.nullable(),
      auto: z.boolean(),
      candidates: z.array(named),
    }),
  ),
  statuses: z.array(
    z.object({
      from: named.extend({ category: z.enum(ISSUE_STATUS_CATEGORIES) }),
      to: named.nullable(),
      auto: z.boolean(),
      candidates: z.array(named.extend({ category: z.enum(ISSUE_STATUS_CATEGORIES) })),
    }),
  ),
  tickets: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      title: z.string(),
      kind: z.enum(['ticket', 'subtask']),
      dropped: z.array(z.object({ key: z.string(), name: z.string(), value: z.string() })),
      missingRequired: z.array(z.string()),
    }),
  ),
  cleared: z.object({
    sprint: z.string().nullable(),
    fixVersion: z.string().nullable(),
    epic: z.string().nullable(),
    detachedChildren: z.number(),
  }),
  unmapped: z.boolean(),
})

const outcome = z.object({
  id: z.string(),
  key: z.string().nullable(),
  title: z.string().nullable(),
  status: z.enum(BULK_OUTCOME_STATUSES),
  reason: z.string().nullable(),
})

/** Lit la correspondance d'un déplacement, qu'elle vienne de l'aperçu ou d'un refus 409. */
export const parseMovePlan = (payload: unknown): MovePlan => movePlan.parse(payload) as MovePlan

/** Plan joint à un refus `move_unmapped` ; nul quand la charge ne se lit pas. */
export const parseRefusedPlan = (payload: unknown): MovePlan | null => {
  const plan: unknown =
    typeof payload === 'object' && payload !== null && 'plan' in payload ? payload.plan : null
  const result = movePlan.safeParse(plan)

  return result.success ? (result.data as MovePlan) : null
}

export const parseCloneResult = (payload: unknown): CloneResult =>
  z
    .object({
      issue: issueSchema,
      copied: z.object({
        subtasks: z.number(),
        links: z.number(),
        attachments: z.number(),
        watchers: z.number(),
      }),
      skipped: z.object({ subtasks: z.number(), links: z.number(), attachments: z.number() }),
    })
    .parse(payload) as CloneResult

export const parseMoveResult = (payload: unknown): MoveResult =>
  z
    .object({ issue: issueSchema, subtasks: z.array(issueSchema), plan: movePlan })
    .parse(payload) as MoveResult

export const parseBulkResult = (payload: unknown): BulkResult =>
  z
    .object({
      results: z.array(outcome),
      summary: z.object({ done: z.number(), skipped: z.number(), failed: z.number() }),
    })
    .parse(payload)

/** Charge d'un refus `subtasks_not_done` ; nulle quand elle ne se lit pas. */
export const parseSubtasksRefusal = (payload: unknown): SubtasksRefusal | null => {
  const result = z
    .object({
      openSubtasks: z.number(),
      cascade: z.boolean(),
      target: named,
    })
    .safeParse(payload)

  return result.success ? result.data : null
}

/** Champs et valeurs abandonnés d'un refus `move_drops_values`. */
export const parseDropped = (
  payload: unknown,
): { ticket: string; name: string; value: string }[] => {
  const dropped: unknown =
    typeof payload === 'object' && payload !== null && 'dropped' in payload ? payload.dropped : null
  const result = z
    .array(z.object({ ticket: z.string(), name: z.string(), value: z.string() }))
    .safeParse(dropped)

  return result.success ? result.data : []
}
