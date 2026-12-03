// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { defineTool } from '../tool.types.js'
import { READ_ONLY, UNTRUSTED_NOTE, ticketKey, line } from './shared.js'
import { bodyText, commentView, ticketView } from './views.js'
import { pagingQuery } from '../../api-v1/core/pagination.js'
import { v1SearchQuery } from '../../api-v1/search/search.controller.js'
import { toSearchHit } from '../../api-v1/search/search.dto.js'
import { toComment } from '../../api-v1/tickets/comment.dto.js'
import { toLink } from '../../api-v1/tickets/link.dto.js'
import { toTicket, toTransition } from '../../api-v1/tickets/ticket.dto.js'
import { ticketListQuery, toInternalQuery } from '../../api-v1/tickets/ticket.schemas.js'
import { parseListQuery } from '../../issues/issue-list-query.js'
import { pageUrl, ticketUrl } from '../mcp-result.js'

/** Au plus ce nombre d'enfants d'un epic dans `jalon_get_ticket`. */
const CHILDREN_MAX = 50

const search = defineTool({
  name: 'jalon_search',
  title: 'Search tickets and pages',
  description:
    'Full-text search over the tickets and pages the token can read, best first, at most 50 results (no next page). A ticket number alone (`104`, `#104`, `PROJ-104`, `proj 104`) lists the tickets with that number first. Archived tickets are included and flagged. Search before creating anything, to find an existing ticket or page.',
  input: v1SearchQuery,
  annotations: READ_ONLY,
  run: async ({ principal, kit }, query) => {
    const hits = await kit.search.search(
      principal,
      query.q,
      query.project,
      query.kind,
      query.context,
    )
    const items = hits.map(toSearchHit).map((hit) => ({
      ...hit,
      url:
        hit.kind === 'issue'
          ? ticketUrl(kit.origin, hit.key)
          : pageUrl(kit.origin, hit.spaceKey, hit.id),
    }))

    return {
      text: [
        `${String(items.length)} result(s):`,
        ...items.map((hit) =>
          hit.kind === 'issue'
            ? `- ticket ${hit.key} [${hit.status.name}]${hit.archived ? ' (archived)' : ''} ${hit.title}`
            : `- ${hit.pageKind} ${hit.id} (space ${hit.spaceKey}) ${hit.title}`,
        ),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items, nextCursor: null },
    }
  },
})

const listTickets = defineTool({
  name: 'jalon_list_tickets',
  title: 'List tickets',
  description:
    'Tickets of the projects the token can read, most recently updated first. Filters combine with AND. Archived tickets are left out unless `archived` is `only` or `all`. Descriptions are not included: read a ticket with jalon_get_ticket.',
  input: ticketListQuery,
  annotations: READ_ONLY,
  run: async (context, query) => {
    const { principal, kit } = context
    const projectIds = await kit.projectIds(query.project)
    if (projectIds?.length === 0) {
      return { text: '0 ticket(s).', data: { items: [], nextCursor: null } }
    }
    const page = await kit.issues.listAcross(
      principal,
      await parseListQuery(toInternalQuery(query, projectIds), principal.userId, kit.values, null),
    )
    const items = page.issues.map((issue) => ticketView(context, toTicket(issue)))

    return {
      text: [
        `${String(items.length)} ticket(s)${page.nextCursor === null ? '' : `, more with cursor ${page.nextCursor}`}:`,
        ...page.issues.map(
          (i) => `- ${i.key} [${i.status.name}] (${i.type.name}, ${i.priority}) ${i.title}`,
        ),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items, nextCursor: page.nextCursor },
    }
  },
})

const getTicket = defineTool({
  name: 'jalon_get_ticket',
  title: 'Get a ticket',
  description:
    'One ticket with its description as Markdown, its parent (an epic, or the parent ticket of a sub-task), its children (the tickets of an epic, the sub-tasks of another ticket) with their status, the number of comments and its links to other tickets, whether it is archived (an archived ticket is read-only) and its `version`, which updates and transitions take back.',
  input: z.strictObject({
    ticket: ticketKey,
    offset: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Characters to skip when the description was cut.'),
  }),
  annotations: READ_ONLY,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'project.read')
    const issue = await kit.issues.get(projectId, number)
    const children =
      issue.childCount === 0
        ? []
        : (
            await kit.issues.listAcross(
              principal,
              await parseListQuery(
                {
                  project: [projectId],
                  parent: issue.id,
                  sort: 'number',
                  order: 'asc',
                  limit: CHILDREN_MAX,
                },
                principal.userId,
                kit.values,
                null,
              ),
            )
          ).issues.map((child) => ({
            key: child.key,
            title: child.title,
            type: child.type.name,
            status: child.status.name,
            url: ticketUrl(kit.origin, child.key),
          }))
    const links = (await kit.links.list(principal, projectId, number)).map(toLink)
    const view = ticketView(context, toTicket(issue), {
      description: true,
      ...(args.offset === undefined ? {} : { offset: args.offset }),
    })
    const description = view['description'] as Parameters<typeof bodyText>[1]

    return {
      text: [
        line(
          `${issue.key} [${issue.status.name}]`,
          `(${issue.type.name}, ${issue.priority})`,
          `version ${String(issue.version)}`,
        ),
        `Title: ${issue.title}`,
        `Parent: ${issue.parent === null ? 'none' : `${issue.parent.key} ${issue.parent.title}`}. Children: ${String(children.length)} (sub-tasks: ${String(issue.subtaskCount)}, done: ${String(issue.subtaskDone)}). Comments: ${String(issue.commentCount)}.`,
        `Links: ${links.map((link) => `${link.relation} ${link.ticket?.key ?? '(not readable)'}`).join('; ') || 'none'}.`,
        issue.archivedAt === null ? '' : 'Archived: read-only until restored.',
        `URL: ${ticketUrl(kit.origin, issue.key)}`,
        'Description:',
        bodyText(context, description),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { ...view, children, links, childrenTruncated: issue.childCount > children.length },
    }
  },
})

const listTransitions = defineTool({
  name: 'jalon_list_transitions',
  title: 'List the status changes of a ticket',
  description: 'The status changes the token can make now from the ticket current status.',
  input: z.strictObject({ ticket: ticketKey }),
  annotations: READ_ONLY,
  run: async ({ principal, kit }, args) => {
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'project.read')
    const items = (await kit.moves.available(principal, projectId, number)).map(toTransition)

    return {
      text: `${String(items.length)} transition(s): ${items.map((t) => `${t.name} -> ${t.toStatus.name}`).join('; ') || 'none'}.`,
      data: { items, nextCursor: null },
    }
  },
})

const listComments = defineTool({
  name: 'jalon_list_comments',
  title: 'List the comments of a ticket',
  description: 'Comments of a ticket as Markdown, oldest first.',
  input: z.strictObject({ ticket: ticketKey }).extend(pagingQuery.shape),
  annotations: READ_ONLY,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'project.read')
    const page = await kit.comments.list(projectId, number, args.cursor, args.limit)
    const items = page.comments
      .map(toComment)
      .map((comment) => commentView(context, comment, `comment ${comment.id} on ${args.ticket}`))

    return {
      text: [
        `${String(items.length)} comment(s)${page.nextCursor === null ? '' : `, more with cursor ${page.nextCursor}`}.`,
        ...items.map((comment) =>
          bodyText(context, comment['body'] as Parameters<typeof bodyText>[1]),
        ),
      ].join('\n'),
      data: { items, nextCursor: page.nextCursor },
    }
  },
})

export const ticketReadTools = [search, listTickets, getTicket, listTransitions, listComments]
