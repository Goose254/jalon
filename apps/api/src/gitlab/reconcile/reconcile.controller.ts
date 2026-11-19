// -- Imports bibliothèques --
import { Controller, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { ReconcileService } from './reconcile.service.js'
import type { ReconcileResult } from './reconcile.service.js'
import { resourceId } from '../../admin/admin-params.js'
import { AuditService } from '../../audit/audit.service.js'
import {
  GITLAB_RECONCILE_PER_LINK,
  GITLAB_RECONCILE_WINDOW_MS,
} from '../../rate-limit/rate-limit.constants.js'
import { RateLimitService, tooManyAttempts } from '../../rate-limit/rate-limit.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { LinkService } from '../links/link.service.js'

const PROJECT = { project: 'params.projectId' } as const

/** Réconciliation d'un lien à la demande de l'administrateur du projet. */
@Controller('projects/:projectId/gitlab/links/:linkId/reconcile')
export class ReconcileController {
  constructor(
    private readonly reconciliation: ReconcileService,
    private readonly links: LinkService,
    private readonly limits: RateLimitService,
    private readonly audit: AuditService,
  ) {}

  @RequirePermission('project.settings.manage', PROJECT)
  @Post()
  @HttpCode(200)
  async reconcile(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('linkId') linkId: string,
  ): Promise<ReconcileResult> {
    const link = await this.links.require(projectId, resourceId(linkId))
    if (
      !(await this.limits.allow(
        'gitlab-reconcile',
        link.id,
        GITLAB_RECONCILE_PER_LINK,
        GITLAB_RECONCILE_WINDOW_MS,
      ))
    ) {
      throw tooManyAttempts()
    }
    const result = await this.reconciliation.reconcile(link)
    await this.audit.record({
      actorId: principal.userId,
      action: 'gitlab.link_reconciled',
      targetType: 'gitlab_link',
      targetId: link.id,
      data: {
        mergeRequests: result.mergeRequests,
        tags: result.tags,
        branches: result.branches,
        commits: result.commits,
      },
    })

    return result
  }
}
