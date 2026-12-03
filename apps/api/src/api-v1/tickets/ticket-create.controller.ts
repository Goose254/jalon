// -- Imports bibliothèques --
import { Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { ticketSchema, toTicket } from './ticket.dto.js'
import type { TicketDto } from './ticket.dto.js'
import { createIssueBody } from '../../issues/issue.schemas.js'
import type { CreateIssueBody } from '../../issues/issue.schemas.js'
import { IssueService } from '../../issues/issue.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { IdempotencyService } from '../core/idempotency.service.js'
import { ApiV1, Operation, V1Body } from '../core/operation.js'

const create = {
  id: 'createTicket',
  summary: 'Create a ticket',
  description:
    'The reporter is the service account. Naming another assignee needs `issue.assign`. `parentId` names the parent epic, or, for a ticket of a sub-task type, its parent ticket; a sub-task takes the sprint and version of its parent unless the body names others. Honours `Idempotency-Key`.',
  tag: 'Tickets',
  status: 201,
  body: createIssueBody,
  response: ticketSchema,
  idempotent: true,
  errors: [400, 403, 404, 409],
} as const

/** Création d'un ticket dans un projet désigné par son identifiant ou sa clé. */
@ApiV1('projects/:project/tickets')
export class TicketCreateController {
  constructor(
    private readonly access: V1Access,
    private readonly issues: IssueService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @RequirePermission('issue.create', { projectRef: 'params.project' })
  @Operation(create)
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('project') project: string,
    @V1Body() body: CreateIssueBody,
    @Req() request: Request,
  ): Promise<TicketDto> {
    const projectId = await this.access.project(principal, project, 'issue.create')

    return this.idempotency.run(request, principal, async () =>
      toTicket(await this.issues.create(principal, projectId, body)),
    )
  }
}
