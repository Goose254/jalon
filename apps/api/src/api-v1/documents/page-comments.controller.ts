// -- Imports bibliothèques --
import { Get, Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { pageCommentPageSchema, pageCommentSchema, toPageComment } from './document.dto.js'
import { commentBody } from '../../comments/comment.schemas.js'
import { PageCommentService } from '../../page-comments/page-comment.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { IdempotencyService } from '../core/idempotency.service.js'
import { ApiV1, Operation, V1Body, V1Query } from '../core/operation.js'
import { pagingQuery } from '../core/pagination.js'

const PAGE = { page: 'params.pageId' } as const

const list = {
  id: 'listPageComments',
  summary: 'List the comments of a page',
  description: 'Oldest first.',
  tag: 'Pages',
  query: pagingQuery,
  response: pageCommentPageSchema,
  errors: [400, 404],
} as const

const create = {
  id: 'createPageComment',
  summary: 'Comment on a page',
  description:
    'The author is the service account. Mentions notify people who can read the page. Honours `Idempotency-Key`.',
  tag: 'Pages',
  status: 201,
  body: commentBody,
  response: pageCommentSchema,
  idempotent: true,
  errors: [400, 403, 404],
} as const

/** Commentaires d'une page : liste et création. */
@ApiV1('pages/:pageId/comments')
export class V1PageCommentsController {
  constructor(
    private readonly comments: PageCommentService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @RequirePermission('page.read', PAGE)
  @Operation(list)
  @Get()
  async list(
    @Param('pageId') pageId: string,
    @V1Query() query: z.infer<typeof pagingQuery>,
  ): Promise<{ items: ReturnType<typeof toPageComment>[]; nextCursor: string | null }> {
    const page = await this.comments.list(pageId, query.cursor, query.limit)

    return { items: page.comments.map(toPageComment), nextCursor: page.nextCursor }
  }

  @RequirePermission('page.comment', PAGE)
  @Operation(create)
  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @V1Body() body: z.infer<typeof commentBody>,
    @Req() request: Request,
  ): Promise<ReturnType<typeof toPageComment>> {
    return this.idempotency.run(request, principal, async () =>
      toPageComment(await this.comments.create(principal, pageId, body.body)),
    )
  }
}
