// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { recordField } from './field-audit.js'
import { FieldOptionRepo } from './field-option.repo.js'
import type { OptionRefusal, OptionWriteResult } from './field-option.repo.js'
import type { OptionChange } from './field.schemas.js'
import type { CustomFieldView } from './fields.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

const refuse = (reason: OptionRefusal): Error =>
  reason === 'name_taken' || reason === 'limit_reached'
    ? conflict(reason)
    : new BadRequestException('Requête invalide.')

const accepted = (result: OptionWriteResult): CustomFieldView => {
  if (result === null) {
    throw new NotFoundException()
  }
  if (typeof result === 'string') {
    throw refuse(result)
  }

  return result
}

/** Options d'un champ à choix : ajout, libellé, ordre, archivage et suppression ; chaque réponse est le champ à jour. */
@Injectable()
export class FieldOptionService {
  constructor(
    private readonly options: FieldOptionRepo,
    private readonly audit: AuditService,
  ) {}

  async add(
    caller: AuthzCaller,
    projectId: string,
    fieldId: string,
    label: string,
  ): Promise<CustomFieldView> {
    const field = accepted(await this.options.add(projectId, fieldId, label))
    await recordField(this.audit, caller, 'option_add', projectId, 'custom_field', fieldId, {
      label,
    })

    return field
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    fieldId: string,
    optionId: string,
    change: OptionChange,
  ): Promise<CustomFieldView> {
    const field = accepted(await this.options.update(projectId, fieldId, optionId, change))
    await this.record(caller, 'option_update', projectId, optionId, {
      fieldId,
      fields: Object.keys(change).sort(),
    })

    return field
  }

  async reorder(
    caller: AuthzCaller,
    projectId: string,
    fieldId: string,
    ids: readonly string[],
  ): Promise<CustomFieldView> {
    const field = accepted(await this.options.reorder(projectId, fieldId, ids))
    await recordField(this.audit, caller, 'option_update', projectId, 'custom_field', fieldId, {
      fields: ['order'],
    })

    return field
  }

  async setArchived(
    caller: AuthzCaller,
    projectId: string,
    fieldId: string,
    optionId: string,
    archived: boolean,
  ): Promise<CustomFieldView> {
    const field = accepted(await this.options.setArchived(projectId, fieldId, optionId, archived))
    await this.record(caller, archived ? 'option_archive' : 'option_restore', projectId, optionId, {
      fieldId,
    })

    return field
  }

  async delete(
    caller: AuthzCaller,
    projectId: string,
    fieldId: string,
    optionId: string,
  ): Promise<void> {
    const result = await this.options.remove(projectId, fieldId, optionId)
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    if (result === 'in_use') {
      throw conflict('option_in_use')
    }
    await this.record(caller, 'option_delete', projectId, optionId, { fieldId })
  }

  private record(
    caller: AuthzCaller,
    action: string,
    projectId: string,
    id: string,
    data: Record<string, string | string[] | null>,
  ): Promise<void> {
    return recordField(this.audit, caller, action, projectId, 'custom_field_option', id, data)
  }
}
