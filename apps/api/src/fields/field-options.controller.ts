// -- Imports bibliothèques --
import { Body, Controller, Delete, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { FieldOptionService } from './field-option.service.js'
import { createOptionBody, orderBody, updateOptionBody } from './field.schemas.js'
import type { CustomFieldView } from './fields.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Options d'un champ à choix : chaque réponse est le champ à jour, options comprises. */
@Controller('projects/:projectId/fields/:fieldId/options')
export class FieldOptionsController {
  constructor(private readonly options: FieldOptionService) {}

  @RequirePermission('project.fields.manage', PROJECT)
  @Post()
  add(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Body() body: unknown,
  ): Promise<CustomFieldView> {
    const { label } = parseBody(createOptionBody, body)

    return this.options.add(principal, projectId, resourceId(fieldId), label)
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Put('order')
  reorder(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Body() body: unknown,
  ): Promise<CustomFieldView> {
    const { ids } = parseBody(orderBody, body)

    return this.options.reorder(principal, projectId, resourceId(fieldId), ids)
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Patch(':optionId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Param('optionId') optionId: string,
    @Body() body: unknown,
  ): Promise<CustomFieldView> {
    return this.options.update(
      principal,
      projectId,
      resourceId(fieldId),
      resourceId(optionId),
      parseBody(updateOptionBody, body),
    )
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Post(':optionId/archive')
  @HttpCode(200)
  archive(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Param('optionId') optionId: string,
  ): Promise<CustomFieldView> {
    return this.options.setArchived(
      principal,
      projectId,
      resourceId(fieldId),
      resourceId(optionId),
      true,
    )
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Post(':optionId/restore')
  @HttpCode(200)
  restore(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Param('optionId') optionId: string,
  ): Promise<CustomFieldView> {
    return this.options.setArchived(
      principal,
      projectId,
      resourceId(fieldId),
      resourceId(optionId),
      false,
    )
  }

  @RequirePermission('project.fields.manage', PROJECT)
  @Delete(':optionId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('fieldId') fieldId: string,
    @Param('optionId') optionId: string,
  ): Promise<void> {
    return this.options.delete(principal, projectId, resourceId(fieldId), resourceId(optionId))
  }
}
