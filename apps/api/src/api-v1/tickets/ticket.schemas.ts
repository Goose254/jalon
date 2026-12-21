// -- Imports bibliothèques --
import { ISSUE_ARCHIVED_FILTERS, ISSUE_PRIORITIES, ISSUE_STATUS_CATEGORIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { pagingShape } from '../core/pagination.js'

/** Les tris que la liste publique offre. */
const TICKET_SORTS = ['updated', 'created', 'priority', 'dueDate', 'number'] as const

/** Un paramètre qu'on peut répéter : une valeur seule ou une liste. */
const many = (description: string) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .describe(description)

const isUuid = (value: string): boolean => z.uuid().safeParse(value).success

/** Les statuts désignés par identifiant d'un côté, par nom de l'autre : un nom n'a pas la forme d'un uuid. */
const splitStatus = (values: string | string[]): { status?: string[]; statusName?: string[] } => {
  const all = typeof values === 'string' ? [values] : values
  const ids = all.filter(isUuid)
  const names = all.filter((value) => !isUuid(value))

  return {
    ...(ids.length > 0 ? { status: ids } : {}),
    ...(names.length > 0 ? { statusName: names } : {}),
  }
}

/**
 * Filtres de la liste des tickets. Un paramètre répété se cumule (`status=a&status=b`). `project` accepte des
 * identifiants ou des clés ; `assignee` accepte un identifiant, `none` (sans responsable) ou `me` (le compte de service).
 */
export const ticketListQuery = z
  .object({
    project: many('Project ids or keys.'),
    status: many('Status ids or names (case-insensitive); a ticket matches any of them.'),
    type: many('Issue type ids.'),
    priority: many(`Priorities: ${ISSUE_PRIORITIES.join(', ')}.`),
    assignee: many('Account ids, `none` or `me`.'),
    label: many('Labels; a ticket must carry all of them.'),
    category: z
      .union([z.enum(ISSUE_STATUS_CATEGORIES), z.array(z.enum(ISSUE_STATUS_CATEGORIES))])
      .optional()
      .describe(
        `Status categories: ${ISSUE_STATUS_CATEGORIES.join(', ')}. A ticket matches any of them.`,
      ),
    updatedSince: z.iso
      .datetime({ offset: true })
      .optional()
      .describe('Only tickets updated at or after this instant.'),
    updatedBefore: z.iso
      .datetime({ offset: true })
      .optional()
      .describe('Only tickets last updated strictly before this instant.'),
    dueBefore: z.iso.date().optional().describe('Only tickets due on or before this date.'),
    dueAfter: z.iso.date().optional().describe('Only tickets due on or after this date.'),
    sort: z
      .enum(TICKET_SORTS)
      .optional()
      .describe('Sort key; `updated` by default. A cursor only works with the sort it came from.'),
    order: z.enum(['asc', 'desc']).optional().describe('Sort direction; `desc` by default.'),
    archived: z
      .enum(ISSUE_ARCHIVED_FILTERS)
      .optional()
      .describe(
        'Archived tickets: `exclude` (default) leaves them out, `only` lists only them, `all` mixes both.',
      ),
    q: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe(
        'Text in the title, or a ticket number (`104`, `#104`, `PROJ-104`, `proj 104`) which also matches the key the ticket had before a move.',
      ),
    ...pagingShape,
  })
  .strict()

export type TicketListQuery = z.infer<typeof ticketListQuery>

/** La chaîne de requête que le jugement interne des listes de tickets attend. */
export const toInternalQuery = (
  query: TicketListQuery,
  projectIds: readonly string[] | undefined,
): Record<string, unknown> => ({
  ...(query.status === undefined ? {} : splitStatus(query.status)),
  ...(query.type === undefined ? {} : { type: query.type }),
  ...(query.priority === undefined ? {} : { priority: query.priority }),
  ...(query.assignee === undefined ? {} : { assignee: query.assignee }),
  ...(query.label === undefined ? {} : { label: query.label }),
  ...(query.category === undefined ? {} : { category: query.category }),
  ...(query.updatedSince === undefined ? {} : { updatedAfter: query.updatedSince }),
  ...(query.updatedBefore === undefined ? {} : { updatedBefore: query.updatedBefore }),
  ...(query.dueBefore === undefined ? {} : { dueBefore: query.dueBefore }),
  ...(query.dueAfter === undefined ? {} : { dueAfter: query.dueAfter }),
  ...(query.q === undefined ? {} : { q: query.q }),
  ...(query.archived === undefined ? {} : { archived: query.archived }),
  ...(projectIds === undefined ? {} : { project: projectIds }),
  // Les sous-tâches sont des tickets : la liste publique les sert toutes, avec leur parent.
  subtasks: true,
  sort: query.sort ?? 'updated',
  order: query.order ?? 'desc',
  ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
  limit: query.limit,
})
