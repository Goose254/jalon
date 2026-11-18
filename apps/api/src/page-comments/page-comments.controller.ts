// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { PageCommentService } from './page-comment.service.js'
import type { PageCommentPage, PageCommentView } from './page-comment.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { commentBody, commentsQuery } from '../comments/comment.schemas.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const

/** Commentaires d'une page : liste, création, modification par l'auteur, suppression, résolution. */
@Controller('pages/:pageId/comments')
export class PageCommentsController {
  constructor(private readonly comments: PageCommentService) {}

  @RequirePermission('page.read', PAGE)
  @Get()
  list(@Param('pageId') pageId: string, @Query() query: unknown): Promise<PageCommentPage> {
    const { cursor, limit } = parseBody(commentsQuery, query)

    return this.comments.list(pageId, cursor, limit)
  }

  @RequirePermission('page.comment', PAGE)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<PageCommentView> {
    return this.comments.create(principal, pageId, parseBody(commentBody, body).body)
  }

  @RequirePermission('page.comment', PAGE)
  @Patch(':commentId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('commentId') commentId: string,
    @Body() body: unknown,
  ): Promise<PageCommentView> {
    return this.comments.update(
      principal,
      pageId,
      resourceId(commentId),
      parseBody(commentBody, body).body,
    )
  }

  // Le droit dépend de l'auteur : le service le décide, la route n'exige que la lecture.
  @RequirePermission('page.read', PAGE)
  @Delete(':commentId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('commentId') commentId: string,
  ): Promise<void> {
    return this.comments.remove(principal, pageId, resourceId(commentId))
  }

  // L'auteur résout avec `page.comment` ; un autre compte doit détenir `page.comment.moderate`, décidé par le service.
  @RequirePermission('page.comment', PAGE)
  @Post(':commentId/resolve')
  @HttpCode(200)
  resolve(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('commentId') commentId: string,
  ): Promise<PageCommentView> {
    return this.comments.resolve(principal, pageId, resourceId(commentId), true)
  }

  @RequirePermission('page.comment', PAGE)
  @Post(':commentId/reopen')
  @HttpCode(200)
  reopen(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('commentId') commentId: string,
  ): Promise<PageCommentView> {
    return this.comments.resolve(principal, pageId, resourceId(commentId), false)
  }
}
