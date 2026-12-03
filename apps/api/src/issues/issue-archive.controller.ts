// -- Imports bibliothèques --
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { IssueArchiveService } from './issue-archive.service.js'
import { issueNumber } from './issue-params.js'
import { IssueViewerService } from './issue-viewer.service.js'
import { archiveIssueBody } from './issue.schemas.js'
import type { IssueView } from './issue.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Archive un ticket terminé, ou le restaure ; le service ajoute le droit de modifier le ticket. */
@Controller('projects/:projectId/issues/:number')
export class IssueArchiveController {
  constructor(
    private readonly archives: IssueArchiveService,
    private readonly viewer: IssueViewerService,
  ) {}

  @RequirePermission('issue.archive', PROJECT)
  @Post('archive')
  @HttpCode(200)
  async archive(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    const { version } = parseBody(archiveIssueBody, body ?? {})

    return this.viewer.mark(
      principal.userId,
      await this.archives.archive(principal, projectId, issueNumber(number), version),
    )
  }

  @RequirePermission('issue.archive', PROJECT)
  @Post('restore')
  @HttpCode(200)
  async restore(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<IssueView> {
    const { version } = parseBody(archiveIssueBody, body ?? {})

    return this.viewer.mark(
      principal.userId,
      await this.archives.restore(principal, projectId, issueNumber(number), version),
    )
  }
}
