// -- Imports bibliothèques --
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { LINK_TYPES } from '../../links/link.types.js'
import type { LinkView } from '../../links/link.types.js'
import { dateTime } from '../core/dto.js'
import { pageOf } from '../core/pagination.js'

const RELATIONS = [
  'blocks',
  'blocked_by',
  'relates',
  'duplicates',
  'duplicated_by',
  'clones',
  'cloned_by',
] as const

export const linkSchema = z
  .object({
    id: z.uuid(),
    type: z
      .enum(LINK_TYPES)
      .describe('The stored type, read from the source ticket to the target.'),
    relation: z.enum(RELATIONS).describe('The link as seen from the ticket of the route.'),
    ticket: z
      .object({
        key: z.string(),
        title: z.string(),
        status: z.object({
          id: z.uuid(),
          name: z.string(),
          category: z.enum(ISSUE_STATUS_CATEGORIES),
        }),
      })
      .nullable()
      .describe('The other ticket; null when it is in a project the token cannot read.'),
    createdAt: dateTime,
  })
  .meta({ id: 'TicketLink' })

export const linkPageSchema = pageOf(linkSchema, 'TicketLinkPage')

/** Un lien tel que l'API publique le sert : l'autre ticket n'y figure que s'il est lisible. */
export const toLink = (link: LinkView): z.infer<typeof linkSchema> => ({
  id: link.id,
  type: link.type,
  relation: link.relation,
  ticket: link.issue.visible
    ? {
        key: link.issue.key,
        title: link.issue.title,
        status: {
          id: link.issue.status.id,
          name: link.issue.status.name,
          category: link.issue.status.category,
        },
      }
    : null,
  createdAt: link.createdAt.toISOString(),
})
