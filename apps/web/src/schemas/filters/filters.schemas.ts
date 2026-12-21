// -- Imports bibliothèques --
import { ISSUE_PRIORITIES, ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { SavedFilter } from '@/types/filters/filters.types'
import type { IssueFilters } from '@/types/issues/issues.types'

/** Longueur maximale du nom d'un filtre, la même que celle de l'API. */
export const FILTER_NAME_MAX: number = 100

/** Nom d'un filtre : rogné, de 1 à 100 caractères. */
export const filterNameSchema = z.string().trim().min(1).max(FILTER_NAME_MAX)

const queryShape = z.object({
  status: z.array(z.string()),
  type: z.array(z.string()),
  priority: z.array(z.enum(ISSUE_PRIORITIES)),
  assignee: z.array(z.string()),
  reporter: z.array(z.string()),
  label: z.array(z.string()),
  category: z.array(z.enum(ISSUE_STATUS_CATEGORIES)),
  project: z.array(z.string()),
  sprint: z.array(z.string()),
  version: z.array(z.string()),
  hasPoints: z.boolean(),
  parent: z.string(),
  dueBefore: z.string(),
  dueAfter: z.string(),
  updatedBefore: z.string(),
  watching: z.boolean(),
  archived: z.enum(['only', 'all']),
  doneBefore: z.string(),
  q: z.string(),
  sort: z.enum(['created', 'updated', 'priority', 'dueDate', 'number', 'rank', 'points']),
  order: z.enum(['asc', 'desc']),
  cf: z.record(z.string(), z.string()),
})

const savedQuery = queryShape.partial()

const savedFilter = z.object({
  id: z.string(),
  name: z.string(),
  projectId: z.string().nullable(),
  query: savedQuery,
  shared: z.boolean(),
  owner: z.object({ id: z.string(), displayName: z.string() }),
  mine: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

/** Lit la requête d'un filtre enregistré ; ce qui ne se lit pas est écarté, jamais envoyé à la liste. */
export const parseSavedQuery = (payload: unknown): IssueFilters => {
  const result = savedQuery.safeParse(payload)

  return result.success ? result.data : {}
}

/** Lit GET /filters. */
export const parseSavedFilters = (payload: unknown): SavedFilter[] =>
  z.object({ filters: z.array(savedFilter) }).parse(payload).filters

/** Lit un filtre enregistré, réponse d'une création ou d'une modification. */
export const parseSavedFilter = (payload: unknown): SavedFilter => savedFilter.parse(payload)
