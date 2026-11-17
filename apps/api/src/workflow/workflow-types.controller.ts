// -- Imports bibliothèques --
import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { IssueTypeService } from './issue-type.service.js'
import { createTypeBody, updateTypeBody } from './workflow.schemas.js'
import type { IssueTypeView } from './workflow.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Types de ticket d'un projet : création, réglages et suppression. */
@Controller('projects/:projectId/workflow/types')
export class WorkflowTypesController {
  constructor(private readonly types: IssueTypeService) {}

  @RequirePermission('project.workflow.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<IssueTypeView> {
    return this.types.create(principal, projectId, parseBody(createTypeBody, body))
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Patch(':typeId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('typeId') typeId: string,
    @Body() body: unknown,
  ): Promise<IssueTypeView> {
    return this.types.update(
      principal,
      projectId,
      resourceId(typeId),
      parseBody(updateTypeBody, body),
    )
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Delete(':typeId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('typeId') typeId: string,
  ): Promise<void> {
    return this.types.delete(principal, projectId, resourceId(typeId))
  }
}
