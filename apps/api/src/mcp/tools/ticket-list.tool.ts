// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { READ_ONLY, UNTRUSTED_NOTE, without } from './shared.js'
import { compactTicketView, ticketView } from './views.js'
import { toTicket } from '../../api-v1/tickets/ticket.dto.js'
import { ticketListQuery, toInternalQuery } from '../../api-v1/tickets/ticket.schemas.js'
import { parseListQuery } from '../../issues/issue-list-query.js'
import { InputProblem } from '../mcp-errors.js'
import { defineTool } from '../tool.types.js'

/** Les champs de la forme complète qu'une liste compacte peut reprendre en entier ; `description` et `key` n'en font pas partie. */
export const COMPACT_EXTRA_FIELDS = [
  'id',
  'number',
  'projectId',
  'type',
  'status',
  'priority',
  'title',
  'reporter',
  'assignee',
  'parent',
  'subtaskCount',
  'dueDate',
  'startDate',
  'points',
  'epicColor',
  'sprint',
  'fixVersion',
  'labels',
  'custom',
  'version',
  'commentCount',
  'attachmentCount',
  'archivedAt',
  'createdAt',
  'updatedAt',
  'url',
] as const

const listInput = ticketListQuery.extend({
  view: z
    .enum(['compact', 'full'])
    .default('compact')
    .describe('`compact` (default) gives the short shape, `full` gives every field of a ticket.'),
  fields: z
    .array(z.enum(COMPACT_EXTRA_FIELDS))
    .max(COMPACT_EXTRA_FIELDS.length)
    .optional()
    .describe(
      'With the compact view: fields of the full shape to add, each with its full value (`assignee` gives the account object with its id). Not accepted with `view: "full"`.',
    ),
})

export const listTickets = defineTool({
  name: 'jalon_list_tickets',
  title: 'List tickets',
  description:
    'Tickets of the projects the token can read, most recently updated first unless `sort` and `order` say otherwise. Filters combine with AND: status ids or names, status category (`todo`, `in_progress`, `done`), type, priority, assignee, label, text, update instant (`updatedSince`, `updatedBefore`), due dates (`dueBefore`, `dueAfter`), archived. Archived tickets are left out unless `archived` is `only` or `all`. Each ticket comes in a compact shape by default (key, title, type, status, category, priority, assignee name, parent key, due date, update instant); `fields` adds fields of the full shape to it, and `view: "full"` gives every field and the address of each ticket. The address of a ticket is `urlTemplate` with its key. Descriptions are not included: read a ticket with jalon_get_ticket.',
  input: listInput,
  annotations: READ_ONLY,
  run: async (context, args) => {
    const { principal, kit } = context
    if (args.view === 'full' && args.fields !== undefined) {
      throw new InputProblem(['fields: only applies to the compact view'])
    }
    const query = without(args, 'view', 'fields')
    const urlTemplate = `${kit.origin}/t/{key}`
    const projectIds = await kit.projectIds(query.project)
    if (projectIds?.length === 0) {
      return {
        text: `0 ticket(s), ${args.view} view.`,
        data: { items: [], nextCursor: null, view: args.view, urlTemplate },
      }
    }
    const page = await kit.issues.listAcross(
      principal,
      await parseListQuery(toInternalQuery(query, projectIds), principal.userId, kit.values, null),
    )
    const items = page.issues.map((issue) =>
      args.view === 'full'
        ? ticketView(context, toTicket(issue))
        : compactTicketView(context, toTicket(issue), args.fields),
    )

    return {
      text: [
        `${String(items.length)} ticket(s), ${args.view} view${page.nextCursor === null ? '' : `, more with cursor ${page.nextCursor}`}:`,
        ...page.issues.map(
          (i) => `- ${i.key} [${i.status.name}] (${i.type.name}, ${i.priority}) ${i.title}`,
        ),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items, nextCursor: page.nextCursor, view: args.view, urlTemplate },
    }
  },
})
