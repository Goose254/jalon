// -- Imports bibliothèques --
import { Body, Controller, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { createBranchBody, createMergeRequestBody } from './action.schemas.js'
import type { CreatedBranch, CreatedMergeRequest } from './action.schemas.js'
import { ActionsService } from './actions.service.js'
import { parseBody } from '../../auth/request-context.js'
import { issueNumber } from '../../issues/issue-params.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Création d'une branche ou d'une demande de fusion depuis un ticket. Le marqueur est la lecture du projet : le service
 * décide du droit de modifier ce ticket (`issue.edit.any`, ou `issue.edit.own` sur un ticket que l'on a déclaré ou reçu).
 */
@Controller('projects/:projectId/issues/:number/development')
export class ActionsController {
  constructor(private readonly actions: ActionsService) {}

  @RequirePermission('project.read', PROJECT)
  @Post('branches')
  createBranch(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<{ branch: CreatedBranch }> {
    return this.actions.createBranch(
      principal,
      projectId,
      issueNumber(number),
      parseBody(createBranchBody, body),
    )
  }

  @RequirePermission('project.read', PROJECT)
  @Post('merge-requests')
  createMergeRequest(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Body() body: unknown,
  ): Promise<{ mergeRequest: CreatedMergeRequest }> {
    return this.actions.createMergeRequest(
      principal,
      projectId,
      issueNumber(number),
      parseBody(createMergeRequestBody, body),
    )
  }
}
