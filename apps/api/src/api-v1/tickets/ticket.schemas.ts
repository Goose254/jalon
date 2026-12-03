// -- Imports bibliothèques --
import { ISSUE_PRIORITIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { pagingShape } from '../core/pagination.js'

/** Un paramètre qu'on peut répéter : une valeur seule ou une liste. */
const many = (description: string) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .describe(description)

/**
 * Filtres de la liste des tickets. Un paramètre répété se cumule (`status=a&status=b`). `project` accepte des
 * identifiants ou des clés ; `assignee` accepte un identifiant, `none` (sans responsable) ou `me` (le compte de service).
 */
export const ticketListQuery = z
  .object({
    project: many('Project ids or keys.'),
    status: many('Status ids.'),
    type: many('Issue type ids.'),
    priority: many(`Priorities: ${ISSUE_PRIORITIES.join(', ')}.`),
    assignee: many('Account ids, `none` or `me`.'),
    label: many('Labels; a ticket must carry all of them.'),
    updatedSince: z.iso
      .datetime({ offset: true })
      .optional()
      .describe('Only tickets updated at or after this instant.'),
    q: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe('Text in the title or the description.'),
    ...pagingShape,
  })
  .strict()

export type TicketListQuery = z.infer<typeof ticketListQuery>

/** La chaîne de requête que le jugement interne des listes de tickets attend. */
export const toInternalQuery = (
  query: TicketListQuery,
  projectIds: readonly string[] | undefined,
): Record<string, unknown> => ({
  ...(query.status === undefined ? {} : { status: query.status }),
  ...(query.type === undefined ? {} : { type: query.type }),
  ...(query.priority === undefined ? {} : { priority: query.priority }),
  ...(query.assignee === undefined ? {} : { assignee: query.assignee }),
  ...(query.label === undefined ? {} : { label: query.label }),
  ...(query.updatedSince === undefined ? {} : { updatedAfter: query.updatedSince }),
  ...(query.q === undefined ? {} : { q: query.q }),
  ...(projectIds === undefined ? {} : { project: projectIds }),
  // Les sous-tâches sont des tickets : la liste publique les sert toutes, avec leur parent.
  subtasks: true,
  sort: 'updated',
  order: 'desc',
  ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
  limit: query.limit,
})
