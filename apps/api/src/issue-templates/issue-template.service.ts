// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { IssueTemplateRepo } from './issue-template.repo.js'
import type { TemplateRefusal, TemplateWriteResult } from './issue-template.repo.js'
import type { NewTemplate, TemplateChange } from './issue-template.schemas.js'
import type { IssueTemplateView } from './issue-template.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/** Refus d'une écriture : un type hors du projet ou un ordre incomplet est une requête invalide. */
const refuse = (reason: TemplateRefusal): Error =>
  reason === 'name_taken'
    ? conflict('name_taken')
    : reason === 'limit_reached'
      ? conflict('template_limit')
      : new BadRequestException('Requête invalide.')

const accepted = (result: TemplateWriteResult): IssueTemplateView => {
  if (result === null) {
    throw new NotFoundException()
  }
  if (typeof result === 'string') {
    throw refuse(result)
  }

  return result
}

/** Modèles de ticket d'un projet : lecture, création, réglages, défaut par type, ordre et suppression. */
@Injectable()
export class IssueTemplateService {
  constructor(
    private readonly templates: IssueTemplateRepo,
    private readonly audit: AuditService,
  ) {}

  list(projectId: string): Promise<IssueTemplateView[]> {
    return this.templates.list(projectId)
  }

  async get(projectId: string, id: string): Promise<IssueTemplateView> {
    return accepted(await this.templates.find(projectId, id))
  }

  async create(
    caller: AuthzCaller,
    projectId: string,
    input: NewTemplate,
  ): Promise<IssueTemplateView> {
    const created = accepted(await this.templates.create(projectId, input))
    await this.record(caller, 'create', projectId, created.id, {
      name: created.name,
      typeId: created.typeId,
    })

    return created
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    change: TemplateChange,
  ): Promise<IssueTemplateView> {
    const updated = accepted(await this.templates.update(projectId, id, change))
    await this.record(caller, 'update', projectId, id, {
      name: updated.name,
      fields: Object.keys(change).sort(),
    })

    return updated
  }

  async setDefault(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    isDefault: boolean,
  ): Promise<IssueTemplateView> {
    const updated = accepted(await this.templates.update(projectId, id, { isDefault }))
    await this.record(caller, isDefault ? 'default_set' : 'default_unset', projectId, id, {
      name: updated.name,
      typeId: updated.typeId,
    })

    return updated
  }

  async reorder(
    caller: AuthzCaller,
    projectId: string,
    ids: readonly string[],
  ): Promise<IssueTemplateView[]> {
    const templates = await this.templates.reorder(projectId, ids)
    if (templates === 'bad_order') {
      throw refuse(templates)
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'template.update',
      targetType: 'project',
      targetId: projectId,
      data: { projectId, fields: ['order'] },
    })

    return templates
  }

  async delete(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    const removed = await this.templates.remove(projectId, id)
    if (removed === null) {
      throw new NotFoundException()
    }
    await this.record(caller, 'delete', projectId, id, { name: removed.name })
  }

  /** Événement d'audit d'un modèle ; son contenu (description, étiquettes) n'y figure jamais. */
  private record(
    caller: AuthzCaller,
    action: string,
    projectId: string,
    id: string,
    data: Record<string, string | string[]>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action: `template.${action}`,
      targetType: 'issue_template',
      targetId: id,
      data: { projectId, ...data },
    })
  }
}
