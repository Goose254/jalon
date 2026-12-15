// -- Imports bibliothèques --
import { guestVisibilitySchema } from '@jalon/shared'
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'

// -- Imports internes --
import { commentBody, commentsQuery, createCommentBody } from './comment.schemas.js'
import { CommentService } from './comment.service.js'
import type { CommentPage } from './comment.service.js'
import type { CommentEditView, CommentView } from './comment.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Commentaires d'un ticket : liste, création, modification par l'auteur, suppression. */
@Controller('projects/:projectId/issues/:number/comments')
export class CommentsController {
  constructor(private readonly comments: CommentService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  list(
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Query() query: unknown,
  ): Promise<CommentPage> {
    const { cursor, limit } = parseBody(commentsQuery, query)

    return this.comments.list(projectId, issueNumber(number), cursor, limit)
  }

  @RequirePermission('issue.comment', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<CommentView> {
    const parsed = parseBody(createCommentBody, body)

    return this.comments.create(principal, projectId, issueNumber(number), parsed.body, {
      guestVisible: parsed.guestVisible === true,
    })
  }

  @RequirePermission('project.guests.manage', PROJECT)
  @Patch(':commentId/guest-visibility')
  setGuestVisible(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('commentId') commentId: string,
    @Body() body: unknown,
  ): Promise<CommentView> {
    return this.comments.setGuestVisible(
      principal,
      projectId,
      issueNumber(number),
      resourceId(commentId),
      parseBody(guestVisibilitySchema, body).visible,
    )
  }

  @RequirePermission('issue.comment', PROJECT)
  @Patch(':commentId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('commentId') commentId: string,
    @Body() body: unknown,
  ): Promise<CommentEditView> {
    return this.comments.update(
      principal,
      projectId,
      issueNumber(number),
      resourceId(commentId),
      parseBody(commentBody, body).body,
    )
  }

  // Le droit dépend de l'auteur : le service le décide, la route n'exige que la lecture.
  @RequirePermission('project.read', PROJECT)
  @Delete(':commentId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('commentId') commentId: string,
  ): Promise<void> {
    return this.comments.remove(principal, projectId, issueNumber(number), resourceId(commentId))
  }
}
