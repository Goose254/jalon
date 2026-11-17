// -- Imports bibliothèques --
import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { TransitionService } from './transition.service.js'
import { createTransitionBody, updateTransitionBody } from './workflow.schemas.js'
import type { TransitionView } from './workflow.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Transitions d'un projet : quel statut peut en suivre quel autre, et quels rôles ouvrent le passage. */
@Controller('projects/:projectId/workflow/transitions')
export class WorkflowTransitionsController {
  constructor(private readonly transitions: TransitionService) {}

  @RequirePermission('project.workflow.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<TransitionView> {
    return this.transitions.create(principal, projectId, parseBody(createTransitionBody, body))
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Patch(':transitionId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('transitionId') transitionId: string,
    @Body() body: unknown,
  ): Promise<TransitionView> {
    return this.transitions.update(
      principal,
      projectId,
      resourceId(transitionId),
      parseBody(updateTransitionBody, body),
    )
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Delete(':transitionId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('transitionId') transitionId: string,
  ): Promise<void> {
    return this.transitions.delete(principal, projectId, resourceId(transitionId))
  }
}
