// -- Imports bibliothèques --
import { Delete, Get, Param, Post } from '@nestjs/common'
import type { z } from 'zod'

// -- Imports internes --
import { linkPageSchema, linkSchema, toLink } from './link.dto.js'
import { resourceId } from '../../admin/admin-params.js'
import { createLinkBody } from '../../links/link.schemas.js'
import { LinkService } from '../../links/link.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { ApiV1, Operation, V1Body, V1Query } from '../core/operation.js'
import { paginateList, pagingQuery } from '../core/pagination.js'

const TAG = 'Tickets'

const list = {
  id: 'listTicketLinks',
  summary: 'List the links of a ticket',
  description: 'Links in both directions, `relation` read from this ticket.',
  tag: TAG,
  query: pagingQuery,
  response: linkPageSchema,
  errors: [400, 404],
} as const

const create = {
  id: 'createTicketLink',
  summary: 'Link two tickets',
  description:
    'Links this ticket (the source) to the ticket `targetKey`, which the token must be able to read. Needs the right to edit this ticket. The type is `blocks`, `relates`, `duplicates` or `clones`; a link that already exists answers 409 `link_exists`.',
  tag: TAG,
  status: 201,
  body: createLinkBody,
  response: linkSchema,
  errors: [400, 403, 404, 409],
} as const

const remove = {
  id: 'deleteTicketLink',
  summary: 'Remove a link',
  description: 'Removes the link from both tickets. Needs the right to edit this ticket.',
  tag: TAG,
  status: 204,
  errors: [403, 404, 409],
} as const

/** Liens d'un ticket : liste, création et suppression, par le service des écrans. */
@ApiV1('tickets/:key/links')
export class TicketLinksController {
  constructor(
    private readonly access: V1Access,
    private readonly links: LinkService,
  ) {}

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(list)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Query() query: z.infer<typeof pagingQuery>,
  ): Promise<{ items: ReturnType<typeof toLink>[]; nextCursor: string | null }> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')
    const page = paginateList(
      await this.links.list(principal, projectId, number),
      query,
      (item) => item.id,
    )

    return { items: page.items.map(toLink), nextCursor: page.nextCursor }
  }

  // Les droits dépendent du ticket (`issue.edit.any`, ou `issue.edit.own` sur le sien) : le service les décide.
  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(create)
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Body() body: z.infer<typeof createLinkBody>,
  ): Promise<ReturnType<typeof toLink>> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')

    return toLink(await this.links.create(principal, projectId, number, body))
  }

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(remove)
  @Delete(':linkId')
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @Param('linkId') linkId: string,
  ): Promise<void> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')

    await this.links.remove(principal, projectId, number, resourceId(linkId))
  }
}
