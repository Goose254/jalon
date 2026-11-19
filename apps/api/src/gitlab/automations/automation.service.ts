// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AutomationRepo } from './automation.repo.js'
import type { CreateAutomationBody, UpdateAutomationBody } from './automation.schemas.js'
import type { AutomationRecord, AutomationView } from './automation.types.js'
import { AuditService } from '../../audit/audit.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict } from '../../authz/conflict.js'
import { LinkRepo } from '../links/link.repo.js'

const toView = (record: AutomationRecord): AutomationView => ({
  id: record.id,
  link: { id: record.linkId, repository: record.linkPath },
  trigger: record.trigger,
  targetBranchPattern: record.targetBranchPattern,
  targetStatus: record.targetStatus,
  fromDone: record.fromDone,
  enabled: record.enabled,
  createdAt: record.createdAt,
})

/** Règles d'automatisation : quand une demande de fusion change d'état, le ticket qu'elle cite passe au statut cible. */
@Injectable()
export class AutomationService {
  constructor(
    private readonly repo: AutomationRepo,
    private readonly links: LinkRepo,
    private readonly audit: AuditService,
  ) {}

  /** Les règles du projet et les liens qu'une règle peut viser. */
  async list(projectId: string): Promise<{
    automations: AutomationView[]
    links: { id: string; repository: string; enabled: boolean; webhook: boolean }[]
  }> {
    const [automations, links] = await Promise.all([
      this.repo.list(projectId),
      this.links.listByProject(projectId),
    ])

    return {
      automations: automations.map(toView),
      links: links.map((link) => ({
        id: link.id,
        repository: link.path,
        enabled: link.enabled,
        webhook: link.hookSecretSealed !== null,
      })),
    }
  }

  async create(
    caller: AuthzCaller,
    projectId: string,
    body: CreateAutomationBody,
  ): Promise<AutomationView> {
    if ((await this.links.findInProject(projectId, body.linkId)) === null) {
      throw new NotFoundException()
    }
    if (!(await this.repo.statusInProject(projectId, body.targetStatusId))) {
      throw conflict('automation_invalid')
    }
    const created = await this.repo.create({
      projectId,
      linkId: body.linkId,
      trigger: body.trigger,
      targetBranchPattern: body.targetBranchPattern ?? null,
      targetStatusId: body.targetStatusId,
      fromDone: body.fromDone ?? false,
      enabled: body.enabled ?? true,
    })
    await this.record(caller, 'gitlab.automation_created', created.id, {
      projectId,
      trigger: created.trigger,
      targetStatusId: created.targetStatus.id,
    })

    return toView(created)
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: UpdateAutomationBody,
  ): Promise<AutomationView> {
    if ((await this.repo.find(projectId, id)) === null) {
      throw new NotFoundException()
    }
    if (
      body.targetStatusId !== undefined &&
      !(await this.repo.statusInProject(projectId, body.targetStatusId))
    ) {
      throw conflict('automation_invalid')
    }
    const updated = await this.repo.update(id, body)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.record(caller, 'gitlab.automation_updated', id, {
      projectId,
      fields: Object.keys(body).sort(),
    })

    return toView(updated)
  }

  async remove(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(projectId, id))) {
      throw new NotFoundException()
    }
    await this.record(caller, 'gitlab.automation_deleted', id, { projectId })
  }

  private record(
    caller: AuthzCaller,
    action: string,
    id: string,
    data: Record<string, string | string[]>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'gitlab_automation',
      targetId: id,
      data,
    })
  }
}
