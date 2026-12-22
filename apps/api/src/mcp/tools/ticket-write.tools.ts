// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { defineTool } from '../tool.types.js'
import {
  CREATES,
  MOVES,
  UPDATES,
  defined,
  idempotencyKey,
  line,
  markdownText,
  projectRef,
  ticketKey,
  without,
} from './shared.js'
import { createFields, resolveReferences, updateFields } from './ticket-fields.js'
import { fillFromTemplate } from './ticket-template.js'
import { commentView, ticketView } from './views.js'
import { toComment } from '../../api-v1/tickets/comment.dto.js'
import { toLink } from '../../api-v1/tickets/link.dto.js'
import { toTicket } from '../../api-v1/tickets/ticket.dto.js'
import { commentBody } from '../../comments/comment.schemas.js'
import { createIssueBody, transitionBody, updateIssueBody } from '../../issues/issue.schemas.js'
import { createLinkBody } from '../../links/link.schemas.js'
import { LINK_TYPES } from '../../links/link.types.js'
import { InputProblem, judge } from '../mcp-errors.js'
import { ticketUrl } from '../mcp-result.js'

const createTicket = defineTool({
  name: 'jalon_create_ticket',
  title: 'Create a ticket',
  description:
    'Creates a ticket in a project. The reporter is the service account. Search first (jalon_search) so as not to duplicate a ticket. Give `type` or `template`: a template (see jalon_list_templates) supplies the type and whatever among description, priority and labels the call leaves out, and puts its title prefix before the title. Returns the ticket with its web address.',
  input: z.strictObject({
    project: projectRef,
    ...createFields,
    type: createFields.type.optional(),
    template: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe('Ticket template name or id (see jalon_list_templates).'),
    idempotencyKey,
  }),
  annotations: CREATES,
  run: async (context, args) => {
    const { principal, kit } = context
    const projectId = await kit.project(principal, args.project, 'issue.create')
    const references = await resolveReferences(context, projectId, args)
    const filled = await fillFromTemplate(kit, projectId, args, references.typeId)
    const description =
      args.description === undefined
        ? filled.description
        : await kit.markdown.ticketDocument(principal, 'description', args.description)
    const body = judge(
      createIssueBody,
      defined({
        ...without(
          args,
          'project',
          'template',
          'type',
          'parent',
          'fixVersion',
          'description',
          'idempotencyKey',
        ),
        ...references,
        ...defined(filled),
        description,
      }),
    )
    const ticket = await kit.idempotency.runKeyed(
      args.idempotencyKey,
      'POST mcp/jalon_create_ticket',
      args,
      principal,
      async () => toTicket(await kit.issues.create(principal, projectId, body)),
    )

    return {
      text: `Created ${ticket.key} "${ticket.title}" (${ticket.type.name}, ${ticket.status.name}). ${ticketUrl(kit.origin, ticket.key)}`,
      data: ticketView(context, ticket, { description: true }),
    }
  },
})

const updateTicket = defineTool({
  name: 'jalon_update_ticket',
  title: 'Update a ticket',
  description:
    'Changes fields of a ticket; send only the fields to change, null clears an optional one. The current version is read for you unless you pass `version` (from jalon_get_ticket); a ticket changed since then answers a `stale` conflict. Use jalon_transition_ticket to change the status.',
  input: z.strictObject({
    ticket: ticketKey,
    version: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Version read with the ticket: a newer ticket is refused.'),
    ...updateFields,
  }),
  annotations: UPDATES,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'project.read')
    const references = await resolveReferences(context, projectId, args)
    const description =
      args.description === undefined || args.description === null
        ? args.description
        : await kit.markdown.ticketDocument(principal, 'description', args.description)
    const fields = defined({
      ...without(args, 'ticket', 'version', 'type', 'parent', 'fixVersion', 'description'),
      ...references,
      description,
    })
    if (Object.keys(fields).length === 0) {
      throw new InputProblem(['at least one field to change is required'])
    }
    const version = args.version ?? (await kit.issues.get(projectId, number)).version
    const body = judge(updateIssueBody, { ...fields, version })
    const ticket = toTicket(await kit.updates.update(principal, projectId, number, body))

    return {
      text: `Updated ${ticket.key} "${ticket.title}" (${ticket.status.name}), now at version ${String(ticket.version)}. ${ticketUrl(kit.origin, ticket.key)}`,
      data: ticketView(context, ticket, { description: true }),
    }
  },
})

const transitionTicket = defineTool({
  name: 'jalon_transition_ticket',
  title: 'Move a ticket to another status',
  description:
    'Moves a ticket to a target status given by name (see jalon_get_project or jalon_list_transitions), or by transition id. Only the changes allowed from the current status and to this token succeed. The current version is read for you unless you pass it.',
  input: z
    .strictObject({
      ticket: ticketKey,
      status: z.string().min(1).max(100).optional().describe('Target status name or id.'),
      transitionId: z.uuid().optional().describe('Transition id from jalon_list_transitions.'),
      version: z.number().int().min(1).optional(),
    })
    .refine((args) => (args.status === undefined) !== (args.transitionId === undefined), {
      message: 'give exactly one of status or transitionId',
    }),
  annotations: MOVES,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'issue.transition')
    const available = await kit.moves.available(principal, projectId, number)
    const wanted = args.status?.toLowerCase()
    const chosen = available.find((transition) =>
      args.transitionId === undefined
        ? transition.toStatus.name.toLowerCase() === wanted ||
          transition.toStatus.id === args.status
        : transition.id === args.transitionId,
    )
    if (chosen === undefined) {
      throw new InputProblem([
        `no allowed transition matches; available: ${available.map((t) => `${t.name} -> ${t.toStatus.name}`).join('; ') || 'none'}`,
      ])
    }
    const version = args.version ?? (await kit.issues.get(projectId, number)).version
    const body = judge(transitionBody, { transitionId: chosen.id, version })
    const ticket = toTicket(await kit.moves.perform(principal, projectId, number, body))

    return {
      text: `${ticket.key} is now "${ticket.status.name}" (version ${String(ticket.version)}). ${ticketUrl(kit.origin, ticket.key)}`,
      data: ticketView(context, ticket),
    }
  },
})

const addComment = defineTool({
  name: 'jalon_add_comment',
  title: 'Comment on a ticket',
  description:
    'Adds a Markdown comment to a ticket as the service account. Mentions of people are not available.',
  input: z.strictObject({ ticket: ticketKey, body: markdownText('Comment'), idempotencyKey }),
  annotations: CREATES,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'issue.comment')
    const document = await kit.markdown.ticketDocument(principal, 'body', args.body)
    const body = judge(commentBody, { body: document })
    const comment = await kit.idempotency.runKeyed(
      args.idempotencyKey,
      'POST mcp/jalon_add_comment',
      args,
      principal,
      async () => toComment(await kit.comments.create(principal, projectId, number, body.body)),
    )
    const view = commentView(context, comment, `comment ${comment.id} on ${args.ticket}`)

    return {
      text: line(`Commented on ${args.ticket}.`, ticketUrl(kit.origin, args.ticket)),
      data: { ...view, ticket: args.ticket },
    }
  },
})

const linkTickets = defineTool({
  name: 'jalon_link_tickets',
  title: 'Link two tickets',
  description:
    'Links `ticket` (the source) to `target` with a type: `blocks` (ticket blocks target), `relates`, `duplicates` (ticket duplicates target) or `clones`. The service account must be able to edit `ticket` and read `target`; a link that already exists is refused. The links of a ticket are listed by jalon_get_ticket.',
  input: z.strictObject({
    ticket: ticketKey,
    target: ticketKey.describe('Key of the other ticket, for example `PROJ-13`.'),
    type: z.enum(LINK_TYPES),
  }),
  annotations: CREATES,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'project.read')
    const body = judge(createLinkBody, { type: args.type, targetKey: args.target })
    const link = toLink(await kit.links.create(principal, projectId, number, body))

    return {
      text: line(
        `Linked ${args.ticket} (${link.relation}) ${link.ticket?.key ?? args.target}.`,
        ticketUrl(kit.origin, args.ticket),
      ),
      data: { ...link, source: args.ticket },
    }
  },
})

export const ticketWriteTools = [
  createTicket,
  updateTicket,
  transitionTicket,
  addComment,
  linkTickets,
]
