// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'

const workflowSchema = z.object({
  types: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      icon: z.string(),
      color: z.string(),
      isEpic: z.boolean(),
      isSubtask: z.boolean().default(false),
      position: z.number(),
      issueCount: z.number(),
    }),
  ),
  statuses: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      category: z.enum(ISSUE_STATUS_CATEGORIES),
      position: z.number(),
      issueCount: z.number(),
    }),
  ),
  transitions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      fromStatusId: z.string().nullable(),
      toStatusId: z.string(),
      roleIds: z.array(z.string()),
    }),
  ),
})

const fieldSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  kind: z.enum(['text', 'long_text', 'number', 'date', 'select', 'multi_select']),
  required: z.boolean(),
  position: z.number(),
  typeIds: z.array(z.string()),
  archived: z.boolean(),
  options: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      position: z.number(),
      archived: z.boolean(),
    }),
  ),
})

/** Lit GET /workflow. */
export const parseWorkflow = (payload: unknown): Workflow => workflowSchema.parse(payload)

/** Lit GET /fields. */
export const parseFields = (payload: unknown): FieldDefinition[] =>
  z.object({ fields: z.array(fieldSchema) }).parse(payload).fields
