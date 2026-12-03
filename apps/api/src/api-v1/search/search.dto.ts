// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES, PAGE_ICON_COLORS, PAGE_ICONS, PAGE_KINDS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { SearchHit } from '../../search/search.types.js'
import { pageOf } from '../core/pagination.js'

const excerpt = z
  .object({
    text: z.string().describe('Plain text; never markup.'),
    matches: z
      .array(z.object({ start: z.number().int(), end: z.number().int() }))
      .describe('Character ranges of the matches in `text` (`end` is exclusive).'),
  })
  .nullable()

const issueHit = z.object({
  kind: z.literal('issue'),
  key: z.string(),
  number: z.number().int(),
  projectId: z.uuid(),
  title: z.string(),
  status: z.object({ name: z.string(), category: z.enum(ISSUE_STATUS_CATEGORIES) }),
  excerpt,
  archived: z.boolean().describe('True for an archived ticket, which stays searchable.'),
})

const pageHit = z.object({
  kind: z.literal('page'),
  id: z.uuid(),
  title: z.string(),
  pageKind: z.enum(PAGE_KINDS),
  icon: z.enum(PAGE_ICONS).nullable(),
  iconColor: z.enum(PAGE_ICON_COLORS).nullable(),
  spaceId: z.uuid(),
  spaceKey: z.string(),
  excerpt,
})

export const searchHitSchema = z
  .discriminatedUnion('kind', [issueHit, pageHit])
  .meta({ id: 'SearchHit' })

export const searchPageSchema = pageOf(searchHitSchema, 'SearchPage')

export type SearchHitDto = z.infer<typeof searchHitSchema>

/** Un résultat tel que l'API publique le sert : les surlignages des titres n'en font pas partie. */
export const toSearchHit = (hit: SearchHit): SearchHitDto =>
  hit.kind === 'issue'
    ? {
        kind: 'issue',
        key: hit.key,
        number: hit.number,
        projectId: hit.projectId,
        title: hit.title,
        status: { name: hit.status.name, category: hit.status.category },
        excerpt:
          hit.excerpt === null ? null : { text: hit.excerpt.text, matches: hit.excerpt.matches },
        archived: hit.archived,
      }
    : {
        kind: 'page',
        id: hit.id,
        title: hit.title,
        pageKind: hit.pageKind,
        icon: hit.icon,
        iconColor: hit.iconColor,
        spaceId: hit.spaceId,
        spaceKey: hit.spaceKey,
        excerpt:
          hit.excerpt === null ? null : { text: hit.excerpt.text, matches: hit.excerpt.matches },
      }
