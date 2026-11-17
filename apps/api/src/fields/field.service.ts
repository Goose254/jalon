// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { recordField } from './field-audit.js'
import { FieldRepo } from './field.repo.js'
import type { FieldRefusal, FieldWriteResult } from './field.repo.js'
import type { FieldChange, NewField } from './field.schemas.js'
import type { CustomFieldView } from './fields.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/** Refus d'une écriture de définition : un type inconnu ou un ordre incomplet est une requête invalide. */
const refuse = (reason: FieldRefusal): Error =>
  reason === 'name_taken' || reason === 'limit_reached'
    ? conflict(reason)
    : new BadRequestException('Requête invalide.')

const accepted = (result: FieldWriteResult): CustomFieldView => {
  if (result === null) {
    throw new NotFoundException()
  }
  if (typeof result === 'string') {
    throw refuse(result)
  }

  return result
}

/** Champs personnalisés d'un projet : lecture, création, réglages, ordre, archivage et suppression. */
@Injectable()
export class FieldService {
  constructor(
    private readonly fields: FieldRepo,
    private readonly audit: AuditService,
  ) {}

  list(projectId: string): Promise<CustomFieldView[]> {
    return this.fields.list(projectId)
  }

  async create(caller: AuthzCaller, projectId: string, input: NewField): Promise<CustomFieldView> {
    const created = accepted(await this.fields.create(projectId, input))
    await this.record(caller, 'create', projectId, created.id, {
      key: created.key,
      kind: created.kind,
    })

    return created
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    change: FieldChange,
  ): Promise<CustomFieldView> {
    const updated = accepted(await this.fields.update(projectId, id, change))
    await this.record(caller, 'update', projectId, id, {
      key: updated.key,
      fields: Object.keys(change).sort(),
    })

    return updated
  }

  async reorder(
    caller: AuthzCaller,
    projectId: string,
    ids: readonly string[],
  ): Promise<CustomFieldView[]> {
    const fields = await this.fields.reorder(projectId, ids)
    if (fields === 'bad_order') {
      throw refuse(fields)
    }
    await recordField(this.audit, caller, 'update', projectId, 'project', projectId, {
      fields: ['order'],
    })

    return fields
  }

  async setArchived(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    archived: boolean,
  ): Promise<CustomFieldView> {
    const field = accepted(await this.fields.setArchived(projectId, id, archived))
    await this.record(caller, archived ? 'archive' : 'restore', projectId, id, { key: field.key })

    return field
  }

  async delete(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    const field = await this.fields.find(projectId, id)
    const result = await this.fields.remove(projectId, id)
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    if (result === 'in_use') {
      throw conflict('field_in_use')
    }
    await this.record(caller, 'delete', projectId, id, { key: field?.key ?? null })
  }

  private record(
    caller: AuthzCaller,
    action: string,
    projectId: string,
    id: string,
    data: Record<string, string | string[] | null>,
  ): Promise<void> {
    return recordField(this.audit, caller, action, projectId, 'custom_field', id, data)
  }
}
