// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { IssueStatus, IssueType, Transition, Workflow } from '@/types/workflow/workflow.types'

const typeSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  isEpic: z.boolean(),
  isSubtask: z.boolean().default(false),
  position: z.number(),
  issueCount: z.number(),
})

const statusSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(ISSUE_STATUS_CATEGORIES),
  position: z.number(),
  issueCount: z.number(),
  wipLimit: z.number().nullable().default(null),
})

const transitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  fromStatusId: z.string().nullable(),
  toStatusId: z.string(),
  roleIds: z.array(z.string()),
})

const workflowSchema = z.object({
  types: z.array(typeSchema),
  statuses: z.array(statusSchema),
  transitions: z.array(transitionSchema),
  wipLimitsBlocking: z.boolean().default(false),
  autoArchiveDays: z.number().nullable().default(null),
})

/** Longueur maximale d'un nom de statut, de transition ou de type, la même que côté serveur. */
export const WORKFLOW_NAME_MAX: number = 60

/** Nom saisi : sans espaces autour, de 1 à 60 caractères. */
export const workflowNameSchema = z.string().trim().min(1).max(WORKFLOW_NAME_MAX)

/** Lit GET /api/projects/:projectId/workflow. */
export const parseWorkflow = (payload: unknown): Workflow => workflowSchema.parse(payload)

/** Lit un statut. */
export const parseStatus = (payload: unknown): IssueStatus => statusSchema.parse(payload)

/** Lit une transition. */
export const parseTransition = (payload: unknown): Transition => transitionSchema.parse(payload)

/** Lit un type de ticket. */
export const parseType = (payload: unknown): IssueType => typeSchema.parse(payload)
