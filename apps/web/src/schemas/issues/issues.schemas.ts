// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import {
  EPIC_COLORS,
  ISSUE_PRIORITIES,
  ISSUE_STATUS_CATEGORIES,
  SPRINT_STATES,
  VERSION_STATES,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { changeOriginSchema } from '@/schemas/shared/changeOrigin.schemas'
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type { HistoryPage, Issue, IssuePage, Transition } from '@/types/issues/issues.types'

export const statusRef = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(ISSUE_STATUS_CATEGORIES),
})

/** Couleur d'un epic ; un nom inconnu de cette version de l'interface vaut la pastille neutre. */
export const epicColorSchema = z.enum(EPIC_COLORS).nullable().catch(null)

/** Parent d'un ticket : son epic avec sa couleur, ou le ticket dont il est une sous-tâche. */
export const parentRef = z.object({
  id: z.string(),
  key: z.string(),
  number: z.number(),
  title: z.string(),
  epicColor: epicColorSchema,
})

const choice = z.object({ id: z.string(), label: z.string() })

const customValue = z.union([z.string(), z.number(), choice, z.array(choice)])

/** Forme d'un ticket tel que l'API le sert ; les listes de versions et d'epics la reprennent. */
export const issueSchema = z.object({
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
  description: documentSchema.nullable(),
  reporter: userRefSchema.nullable(),
  assignee: userRefSchema.nullable(),
  parent: parentRef.nullable(),
  dueDate: z.string().nullable(),
  startDate: z.string().nullable(),
  rank: z.string(),
  points: z.number().nullable(),
  epicColor: epicColorSchema,
  sprint: z.object({ id: z.string(), name: z.string(), state: z.enum(SPRINT_STATES) }).nullable(),
  fixVersion: z
    .object({ id: z.string(), name: z.string(), state: z.enum(VERSION_STATES) })
    .nullable(),
  labels: z.array(z.string()),
  custom: z.record(z.string(), customValue),
  version: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  childCount: z.number(),
  subtaskCount: z.number().default(0),
  subtaskDone: z.number().default(0),
  commentCount: z.number(),
  attachmentCount: z.number(),
  linkCount: z.number(),
  watcherCount: z.number(),
  watching: z.boolean(),
  archivedAt: z.string().nullable().default(null),
  archivedBy: userRefSchema.nullable().default(null),
})

const historyChange = z.object({
  id: z.string(),
  field: z.string(),
  before: z.unknown(),
  after: z.unknown(),
  actor: userRefSchema.nullable(),
  origin: changeOriginSchema.optional(),
  createdAt: z.string(),
})

/** Lit un ticket. */
export const parseIssue = (payload: unknown): Issue => issueSchema.parse(payload) as Issue

/** Lit GET /issues. */
export const parseIssuePage = (payload: unknown): IssuePage =>
  z
    .object({ issues: z.array(issueSchema), nextCursor: z.string().nullable() })
    .parse(payload) as IssuePage

/** Lit GET /issues/:number/transitions. */
export const parseTransitions = (payload: unknown): Transition[] =>
  z
    .object({
      transitions: z.array(z.object({ id: z.string(), name: z.string(), toStatus: statusRef })),
    })
    .parse(payload).transitions

/** Lit GET /issues/:number/history. */
export const parseHistoryPage = (payload: unknown): HistoryPage =>
  z
    .object({ changes: z.array(historyChange), nextCursor: z.string().nullable() })
    .parse(payload) as HistoryPage

/** Ticket courant d'un refus 409 `stale` ; nul quand la charge ne se lit pas. */
export const parseStaleCurrent = (payload: unknown): Issue | null => {
  const current: unknown =
    typeof payload === 'object' && payload !== null && 'current' in payload ? payload.current : null
  const result = issueSchema.safeParse(current)

  return result.success ? (result.data as Issue) : null
}

/** Clés des champs manquants d'un refus `required_field_missing`. */
export const parseMissingFields = (payload: unknown): string[] => {
  const fields: unknown =
    typeof payload === 'object' && payload !== null && 'fields' in payload ? payload.fields : null
  const result = z.array(z.string()).safeParse(fields)

  return result.success ? result.data : []
}
