// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { createFieldBody, orderBody, updateFieldBody } from './field.schemas.js'
import { FieldService } from './field.service.js'
import type { CustomFieldView } from './fields.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Champs personnalisés d'un projet : lecture pour qui lit le projet, gestion sous `project.fields.manage`. */
@Controller('projects/:projectId/fields')
export class FieldsController {
  constructor(private readonly fields: FieldService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  async list(@Param('projectId') projectId: string): Promise<{ fields: CustomFieldView[] }> {
    return { fields: await this.fields.list(projectId) }
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<CustomFieldView> {
    return this.fields.create(principal, projectId, parseBody(createFieldBody, body))
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Put('order')
  async reorder(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<{ fields: CustomFieldView[] }> {
    const { ids } = parseBody(orderBody, body)

    return { fields: await this.fields.reorder(principal, projectId, ids) }
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Patch(':fieldId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Body() body: unknown,
  ): Promise<CustomFieldView> {
    return this.fields.update(
      principal,
      projectId,
      resourceId(fieldId),
      parseBody(updateFieldBody, body),
    )
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Post(':fieldId/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
  ): Promise<CustomFieldView> {
    return this.fields.setArchived(principal, projectId, resourceId(fieldId), true)
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Post(':fieldId/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
  ): Promise<CustomFieldView> {
    return this.fields.setArchived(principal, projectId, resourceId(fieldId), false)
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Delete(':fieldId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
  ): Promise<void> {
    return this.fields.delete(principal, projectId, resourceId(fieldId))
  }
}
