// -- Imports bibliothèques --
import { Body, Controller, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { cloneIssueBody } from './clone.schemas.js'
import { IssueCloneService } from './issue-clone.service.js'
import type { CloneResult } from './issue-clone.service.js'
import { parseBody } from '../../auth/request-context.js'
import { issueNumber } from '../../issues/issue-params.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Copie d'un ticket du projet. */
@Controller('projects/:projectId/issues/:number/clone')
export class CloneController {
  constructor(private readonly clones: IssueCloneService) {}

  @RequirePermission('issue.create', PROJECT)
  @Post()
  clone(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<CloneResult> {
    return this.clones.clone(
      principal,
      projectId,
      issueNumber(number),
      parseBody(cloneIssueBody, body),
    )
  }
}
