// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES, PAGE_ICON_COLORS, PAGE_ICONS, PAGE_KINDS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { SearchHit } from '@/types/search/search.types'

const range = z.object({ start: z.number().int().min(0), end: z.number().int().min(0) })

const excerptSchema = z.object({ text: z.string(), matches: z.array(range) }).nullable()

const issueHitSchema = z.object({
  kind: z.literal('issue').default('issue'),
  key: z.string(),
  number: z.number(),
  projectId: z.string(),
  title: z.string(),
  titleMatches: z.array(range),
  status: z.object({ name: z.string(), category: z.enum(ISSUE_STATUS_CATEGORIES) }),
  excerpt: excerptSchema,
  archived: z.boolean().default(false),
})

const pageHitSchema = z.object({
  kind: z.literal('page'),
  id: z.string(),
  title: z.string(),
  pageKind: z.enum(PAGE_KINDS).catch('page').default('page'),
  icon: z.enum(PAGE_ICONS).nullable().catch(null).default(null),
  iconColor: z.enum(PAGE_ICON_COLORS).nullable().catch(null).default(null),
  titleMatches: z.array(range),
  spaceId: z.string(),
  spaceKey: z.string(),
  excerpt: excerptSchema,
})

const hitSchema = z.union([pageHitSchema, issueHitSchema])

/** Lit GET /search. */
export const parseSearchResults = (payload: unknown): SearchHit[] =>
  z.object({ results: z.array(hitSchema) }).parse(payload).results
