// -- Imports bibliothèques --
import { Get, Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { commentPageSchema, commentSchema, toComment } from './comment.dto.js'
import { commentBody } from '../../comments/comment.schemas.js'
import { CommentService } from '../../comments/comment.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { IdempotencyService } from '../core/idempotency.service.js'
import { ApiV1, Operation, V1Body, V1Query } from '../core/operation.js'
import { pagingQuery } from '../core/pagination.js'

const TAG = 'Tickets'

const list = {
  id: 'listTicketComments',
  summary: 'List the comments of a ticket',
  description: 'Oldest first.',
  tag: TAG,
  query: pagingQuery,
  response: commentPageSchema,
  errors: [400, 404],
} as const

const create = {
  id: 'createTicketComment',
  summary: 'Comment on a ticket',
  description:
    'The author is the service account. Mentions notify people as usual. Honours `Idempotency-Key`.',
  tag: TAG,
  status: 201,
  body: commentBody,
  response: commentSchema,
  idempotent: true,
  errors: [400, 403, 404],
} as const

/** Commentaires d'un ticket : liste et création. */
@ApiV1('tickets/:key/comments')
export class TicketCommentsController {
  constructor(
    private readonly access: V1Access,
    private readonly comments: CommentService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(list)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Query() query: z.infer<typeof pagingQuery>,
  ): Promise<{ items: ReturnType<typeof toComment>[]; nextCursor: string | null }> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')
    const page = await this.comments.list(projectId, number, query.cursor, query.limit)

    return { items: page.comments.map(toComment), nextCursor: page.nextCursor }
  }

  @RequirePermission('issue.comment', { ticketRef: 'params.key' })
  @Operation(create)
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Body() body: z.infer<typeof commentBody>,
    @Req() request: Request,
  ): Promise<ReturnType<typeof toComment>> {
    const { projectId, number } = await this.access.ticket(principal, key, 'issue.comment')

    return this.idempotency.run(request, principal, async () =>
      toComment(await this.comments.create(principal, projectId, number, body.body)),
    )
  }
}
