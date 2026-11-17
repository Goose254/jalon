// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { createAutomationBody, updateAutomationBody } from './automation.schemas.js'
import { AutomationService } from './automation.service.js'
import type { AutomationView } from './automation.types.js'
import { resourceId } from '../../admin/admin-params.js'
import { parseBody } from '../../auth/request-context.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Règles d'automatisation GitLab d'un projet : lues par qui lit le projet, écrites par qui gère le workflow. */
@Controller('projects/:projectId/gitlab/automations')
export class AutomationsController {
  constructor(private readonly automations: AutomationService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  list(@Param('projectId') projectId: string): ReturnType<AutomationService['list']> {
    return this.automations.list(projectId)
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<AutomationView> {
    return this.automations.create(principal, projectId, parseBody(createAutomationBody, body))
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Patch(':automationId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('automationId') automationId: string,
    @Body() body: unknown,
  ): Promise<AutomationView> {
    return this.automations.update(
      principal,
      projectId,
      resourceId(automationId),
      parseBody(updateAutomationBody, body),
    )
  }

  @RequirePermission('project.workflow.manage', PROJECT)
  @Delete(':automationId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('automationId') automationId: string,
  ): Promise<void> {
    return this.automations.remove(principal, projectId, resourceId(automationId))
  }
}
