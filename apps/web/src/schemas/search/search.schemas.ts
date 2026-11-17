// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { SearchHit } from '@/types/search/search.types'

const range = z.object({ start: z.number().int().min(0), end: z.number().int().min(0) })

const hitSchema = z.object({
  key: z.string(),
  number: z.number(),
  projectId: z.string(),
  title: z.string(),
  titleMatches: z.array(range),
  status: z.object({ name: z.string(), category: z.enum(ISSUE_STATUS_CATEGORIES) }),
  excerpt: z.object({ text: z.string(), matches: z.array(range) }).nullable(),
})

/** Lit GET /search. */
export const parseSearchResults = (payload: unknown): SearchHit[] =>
  z.object({ results: z.array(hitSchema) }).parse(payload).results
