// -- Imports bibliothèques --
import { guestShareSchema } from '@jalon/shared'
import type { GuestSharesSummary } from '@jalon/shared'
import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { GuestShareService } from './guest-share.service.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const
const PAGE = { page: 'params.pageId' } as const

/**
 * Partages d'un ticket avec des invités. Qui lit le ticket voit le nombre de partages vivants (la bannière) ; la liste,
 * le partage et la révocation demandent `project.guests.manage`.
 */
@Controller('projects/:projectId/issues/:number/guest-shares')
export class IssueGuestSharesController {
  constructor(private readonly shares: GuestShareService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  summary(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<GuestSharesSummary> {
    return this.shares.issueSummary(principal, projectId, issueNumber(number))
  }

  @RequirePermission('project.guests.manage', PROJECT)
  @Post()
  share(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<GuestSharesSummary> {
    return this.shares.shareIssue(
      principal,
      projectId,
      issueNumber(number),
      parseBody(guestShareSchema, body),
    )
  }

  @RequirePermission('project.guests.manage', PROJECT)
  @Delete(':shareId')
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('shareId') shareId: string,
  ): Promise<GuestSharesSummary> {
    return this.shares.revokeIssue(principal, projectId, issueNumber(number), resourceId(shareId))
  }
}

/** Partages d'une page avec des invités, en lecture seule : mêmes règles que pour un ticket. */
@Controller('pages/:pageId/guest-shares')
export class PageGuestSharesController {
  constructor(private readonly shares: GuestShareService) {}

  @RequirePermission('page.read', PAGE)
  @Get()
  summary(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<GuestSharesSummary> {
    return this.shares.pageSummary(principal, pageId)
  }

  @RequirePermission('project.guests.manage', PAGE)
  @Post()
  share(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<GuestSharesSummary> {
    return this.shares.sharePage(principal, pageId, parseBody(guestShareSchema, body))
  }

  @RequirePermission('project.guests.manage', PAGE)
  @Delete(':shareId')
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('shareId') shareId: string,
  ): Promise<GuestSharesSummary> {
    return this.shares.revokePage(principal, pageId, resourceId(shareId))
  }
}
