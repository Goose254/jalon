// -- Imports bibliothèques --
import { Get, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import {
  ticketPageSchema,
  ticketSchema,
  toTicket,
  toTransition,
  transitionPageSchema,
} from './ticket.dto.js'
import type { TicketDto } from './ticket.dto.js'
import { ticketListQuery, toInternalQuery } from './ticket.schemas.js'
import type { TicketListQuery } from './ticket.schemas.js'
import { CustomValuesService } from '../../fields/custom-values.service.js'
import { parseListQuery } from '../../issues/issue-list-query.js'
import { IssueTransitionService } from '../../issues/issue-transition.service.js'
import { IssueUpdateService } from '../../issues/issue-update.service.js'
import { updateIssueBody, transitionBody } from '../../issues/issue.schemas.js'
import type { UpdateIssueBody } from '../../issues/issue.schemas.js'
import { IssueService } from '../../issues/issue.service.js'
import { ProjectRepo } from '../../projects/project.repo.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { Authenticated, RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { ApiV1, Operation, V1Body, V1Query } from '../core/operation.js'
import { pagingQuery } from '../core/pagination.js'

const TAG = 'Tickets'
const KEY_DESCRIPTION = 'Ticket key, for example `PROJ-12`.'

const list = {
  id: 'listTickets',
  summary: 'List tickets',
  description:
    'Tickets of every project the token can read, most recently updated first. Filters combine with AND.',
  tag: TAG,
  query: ticketListQuery,
  response: ticketPageSchema,
  errors: [400],
} as const

const read = {
  id: 'getTicket',
  summary: 'Read a ticket',
  description: KEY_DESCRIPTION,
  tag: TAG,
  response: ticketSchema,
  errors: [404],
} as const

const edit = {
  id: 'updateTicket',
  summary: 'Edit a ticket',
  description:
    'Send only the fields to change, with the `version` read with the ticket. A stale version answers 409 `stale`.',
  tag: TAG,
  body: updateIssueBody,
  response: ticketSchema,
  errors: [400, 403, 404, 409],
} as const

const transitions = {
  id: 'listTicketTransitions',
  summary: 'List the available transitions',
  description: 'The status changes the token can make now from the current status.',
  tag: TAG,
  query: pagingQuery,
  response: transitionPageSchema,
  errors: [404],
} as const

const transition = {
  id: 'transitionTicket',
  summary: 'Move a ticket to another status',
  tag: TAG,
  body: transitionBody,
  response: ticketSchema,
  errors: [400, 403, 404, 409],
} as const

/** Tickets : liste, lecture, modification et changement de statut, désignés par leur clé. */
@ApiV1('tickets')
export class TicketsController {
  constructor(
    private readonly access: V1Access,
    private readonly issues: IssueService,
    private readonly updates: IssueUpdateService,
    private readonly moves: IssueTransitionService,
    private readonly projects: ProjectRepo,
    private readonly values: CustomValuesService,
  ) {}

  @Authenticated()
  @Operation(list)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @V1Query() query: TicketListQuery,
  ): Promise<{ items: TicketDto[]; nextCursor: string | null }> {
    const projectIds = await this.projectIds(query.project)
    if (projectIds?.length === 0) {
      return { items: [], nextCursor: null }
    }
    const internal = toInternalQuery(query, projectIds)
    const page = await this.issues.listAcross(
      principal,
      await parseListQuery(internal, principal.userId, this.values, null),
    )

    return { items: page.issues.map(toTicket), nextCursor: page.nextCursor }
  }

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(read)
  @Get(':key')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
  ): Promise<TicketDto> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')

    return toTicket(await this.issues.get(projectId, number))
  }

  // Les droits dépendent du ticket et des champs changés : le service les décide, la route n'exige que la lecture.
  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(edit)
  @Patch(':key')
  async update(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Body() body: UpdateIssueBody,
  ): Promise<TicketDto> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')

    return toTicket(await this.updates.update(principal, projectId, number, body))
  }

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(transitions)
  @Get(':key/transitions')
  async available(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
  ): Promise<{ items: ReturnType<typeof toTransition>[]; nextCursor: null }> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')
    const found = await this.moves.available(principal, projectId, number)

    return { items: found.map(toTransition), nextCursor: null }
  }

  @RequirePermission('issue.transition', { ticketRef: 'params.key' })
  @Operation(transition)
  @Post(':key/transitions')
  async perform(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Body() body: { transitionId: string; version: number },
  ): Promise<TicketDto> {
    const { projectId, number } = await this.access.ticket(principal, key, 'issue.transition')

    return toTicket(await this.moves.perform(principal, projectId, number, body))
  }

  /** Identifiants des projets que `project` désigne (identifiants ou clés) ; une clé inconnue est ignorée. */
  private async projectIds(refs: string | string[] | undefined): Promise<string[] | undefined> {
    if (refs === undefined) {
      return undefined
    }
    const ids: string[] = []
    for (const ref of Array.isArray(refs) ? refs : [refs]) {
      const id = /^[0-9a-f-]{36}$/i.test(ref)
        ? ref
        : await this.projects.findIdByKey(ref.toUpperCase())
      if (id !== null) {
        ids.push(id)
      }
    }

    return ids
  }
}
