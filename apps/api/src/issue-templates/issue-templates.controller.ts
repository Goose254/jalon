// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import {
  createTemplateBody,
  defaultBody,
  templateOrderBody,
  updateTemplateBody,
} from './issue-template.schemas.js'
import { IssueTemplateService } from './issue-template.service.js'
import type { IssueTemplateView } from './issue-template.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Modèles de ticket d'un projet : lecture pour qui peut créer un ticket dans le projet (le formulaire de création les
 * propose), gestion sous `project.templates.manage`.
 */
@Controller('projects/:projectId/issue-templates')
export class IssueTemplatesController {
  constructor(private readonly templates: IssueTemplateService) {}

  @RequirePermission('issue.create', PROJECT)
  @Get()
  async list(@Param('projectId') projectId: string): Promise<{ templates: IssueTemplateView[] }> {
    return { templates: await this.templates.list(projectId) }
  }

  @RequirePermission('issue.create', PROJECT)
  @Get(':templateId')
  get(
    @Param('projectId') projectId: string,
    @Param('templateId') templateId: string,
  ): Promise<IssueTemplateView> {
    return this.templates.get(projectId, resourceId(templateId))
  }

  @RequirePermission('project.templates.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<IssueTemplateView> {
    return this.templates.create(principal, projectId, parseBody(createTemplateBody, body))
  }

  @RequirePermission('project.templates.manage', PROJECT)
  @Put('order')
  async reorder(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<{ templates: IssueTemplateView[] }> {
    const { ids } = parseBody(templateOrderBody, body)

    return { templates: await this.templates.reorder(principal, projectId, ids) }
  }

  @RequirePermission('project.templates.manage', PROJECT)
  @Patch(':templateId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('templateId') templateId: string,
    @Body() body: unknown,
  ): Promise<IssueTemplateView> {
    return this.templates.update(
      principal,
      projectId,
      resourceId(templateId),
      parseBody(updateTemplateBody, body),
    )
  }

  @RequirePermission('project.templates.manage', PROJECT)
  @Put(':templateId/default')
  setDefault(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('templateId') templateId: string,
    @Body() body: unknown,
  ): Promise<IssueTemplateView> {
    const { isDefault } = parseBody(defaultBody, body)

    return this.templates.setDefault(principal, projectId, resourceId(templateId), isDefault)
  }

  @RequirePermission('project.templates.manage', PROJECT)
  @Delete(':templateId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('templateId') templateId: string,
  ): Promise<void> {
    return this.templates.delete(principal, projectId, resourceId(templateId))
  }
}
