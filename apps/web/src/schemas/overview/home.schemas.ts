// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES, readHomeLayout } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { parseSavedQuery } from '@/schemas/filters/filters.schemas'
import { userRefSchema } from '@/schemas/shared/userRef.schemas'
import type { Home, HomeRecent } from '@/types/overview/home.types'

const status = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(ISSUE_STATUS_CATEGORIES),
})

const project = { projectId: z.string(), projectKey: z.string(), projectName: z.string() }
const actor = userRefSchema.nullable()

const recent = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('issue'),
    viewedAt: z.string(),
    id: z.string(),
    key: z.string(),
    number: z.number(),
    title: z.string(),
    status,
    ...project,
  }),
  z.object({
    kind: z.literal('page'),
    viewedAt: z.string(),
    id: z.string(),
    title: z.string(),
    spaceId: z.string(),
    spaceKey: z.string(),
  }),
])

const issue = z.object({
  id: z.string(),
  key: z.string(),
  number: z.number(),
  title: z.string(),
  priority: z.string(),
  status,
  dueDate: z.string().nullable(),
  overdue: z.boolean(),
  ...project,
})

const filterBlock = z.object({
  id: z.string(),
  name: z.string(),
  projectId: z.string().nullable(),
  query: z.unknown().transform(parseSavedQuery),
  total: z.number(),
  issues: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      number: z.number(),
      title: z.string(),
      projectId: z.string(),
      status,
    }),
  ),
})

const homeSchema = z.object({
  since: z.string().nullable(),
  assigned: z.object({ total: z.number(), issues: z.array(issue) }),
  notifications: z.object({
    unread: z.number(),
    pageMentions: z.number(),
    items: z.array(
      z.object({
        id: z.string(),
        kind: z.enum(['assigned', 'mentioned', 'comment', 'status_changed', 'automation']),
        issue: z.object({
          key: z.string(),
          title: z.string(),
          projectId: z.string(),
          number: z.number(),
        }),
        actor,
        createdAt: z.string(),
        read: z.boolean(),
      }),
    ),
  }),
  watched: z.object({
    total: z.number(),
    issues: z.array(
      z.object({
        id: z.string(),
        key: z.string(),
        number: z.number(),
        title: z.string(),
        status,
        changedAt: z.string(),
        changedBy: actor,
        field: z.string(),
        ...project,
      }),
    ),
  }),
  sprints: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      startDate: z.string().nullable(),
      endDate: z.string().nullable(),
      totals: z.object({
        issues: z.number(),
        points: z.number(),
        doneIssues: z.number(),
        donePoints: z.number(),
      }),
      ...project,
    }),
  ),
  pages: z.object({
    edited: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        spaceId: z.string(),
        spaceKey: z.string(),
        spaceName: z.string(),
        updatedAt: z.string(),
      }),
    ),
    starred: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        spaceId: z.string(),
        spaceKey: z.string(),
      }),
    ),
  }),
  recents: z.array(recent),
  // La disposition et les blocs ajoutés se lisent avec tolérance : absents, l'accueil d'origine ; une disposition d'une
  // version ultérieure perd ce qui n'est pas connu ici.
  layout: z.unknown().optional().transform(readHomeLayout),
  customised: z.boolean().default(false),
  due: z
    .object({ total: z.number(), until: z.string(), issues: z.array(issue) })
    .nullable()
    .default(null),
  filters: z.array(filterBlock).default([]),
})

export const parseHome = (data: unknown): Home => homeSchema.parse(data)

export const parseRecents = (data: unknown): HomeRecent[] =>
  z.object({ items: z.array(recent) }).parse(data).items
