// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { IssueTypeRepo } from './issue-type.repo.js'
import type { IssueTypeChange, NewIssueType } from './issue-type.repo.js'
import type { IssueTypeView } from './workflow.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/** Types de ticket d'un projet : création, réglages et suppression (refusée tant qu'un ticket en porte un). */
@Injectable()
export class IssueTypeService {
  constructor(
    private readonly types: IssueTypeRepo,
    private readonly audit: AuditService,
  ) {}

  async create(
    caller: AuthzCaller,
    projectId: string,
    input: NewIssueType,
  ): Promise<IssueTypeView> {
    const created = await this.types.create(projectId, input)
    if (created === 'name_taken') {
      throw conflict('name_taken')
    }
    await this.record(caller, 'type_create', projectId, created.id, { name: created.name })

    return created
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    change: IssueTypeChange,
  ): Promise<IssueTypeView> {
    const updated = await this.types.update(projectId, id, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    if (updated === 'invalid_kind') {
      throw new BadRequestException('Requête invalide.')
    }
    if (typeof updated === 'string') {
      throw conflict(updated)
    }
    await this.record(caller, 'type_update', projectId, id, { fields: Object.keys(change).sort() })

    return updated
  }

  async delete(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    const type = await this.types.find(projectId, id)
    const result = await this.types.delete(projectId, id)
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    if (result === 'in_use') {
      throw conflict('type_in_use')
    }
    await this.record(caller, 'type_delete', projectId, id, { name: type?.name ?? null })
  }

  private record(
    caller: AuthzCaller,
    action: string,
    projectId: string,
    id: string,
    data: Record<string, string | string[] | null>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action: `workflow.${action}`,
      targetType: 'issue_type',
      targetId: id,
      data: { projectId, ...data },
    })
  }
}
