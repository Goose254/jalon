// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { IssueStatusRepo } from './issue-status.repo.js'
import type { IssueStatusChange, NewIssueStatus } from './issue-status.repo.js'
import type { IssueStatusView } from './workflow.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { JsonValue } from '../audit/audit.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/** Statuts d'un projet : création, réglages, ordre et suppression avec déplacement des tickets. */
@Injectable()
export class IssueStatusService {
  constructor(
    private readonly statuses: IssueStatusRepo,
    private readonly audit: AuditService,
  ) {}

  async create(
    caller: AuthzCaller,
    projectId: string,
    input: NewIssueStatus,
  ): Promise<IssueStatusView> {
    const created = await this.statuses.create(projectId, input)
    if (created === 'name_taken') {
      throw conflict('name_taken')
    }
    await this.record(caller, 'status_create', created.id, {
      projectId,
      name: created.name,
      category: created.category,
    })

    return created
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    change: IssueStatusChange,
  ): Promise<IssueStatusView> {
    const updated = await this.statuses.update(projectId, id, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    if (typeof updated === 'string') {
      throw conflict(updated)
    }
    await this.record(caller, 'status_update', id, {
      projectId,
      fields: Object.keys(change).sort(),
    })

    return updated
  }

  /** Pose le mode des limites d'en-cours du projet : refuser le déplacement, ou seulement le signaler. */
  async setWipBlocking(caller: AuthzCaller, projectId: string, blocking: boolean): Promise<void> {
    await this.statuses.setWipBlocking(projectId, blocking)
    await this.record(caller, 'wip_blocking', projectId, { projectId, blocking })
  }

  /** Pose la durée d'archivage automatique des tickets terminés ; `null` n'archive jamais. */
  async setAutoArchive(caller: AuthzCaller, projectId: string, days: number | null): Promise<void> {
    await this.statuses.setAutoArchiveDays(projectId, days)
    await this.record(caller, 'auto_archive', projectId, { projectId, days })
  }

  /** Supprime le statut ; ses tickets passent à `moveTo` (obligatoire tant qu'il en contient). */
  async delete(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    moveTo: string | null,
  ): Promise<void> {
    const result = await this.statuses.remove(projectId, id, moveTo, caller.userId)
    switch (result.kind) {
      case 'not_found':
        throw new NotFoundException()
      case 'bad_target':
        throw new BadRequestException('Requête invalide.')
      case 'deleted':
        await this.record(caller, 'status_delete', id, { projectId, moved: result.moved })
        return
      default:
        throw conflict(
          result.kind === 'in_use'
            ? 'status_in_use'
            : result.kind === 'last_status'
              ? 'last_status'
              : 'last_done_status',
        )
    }
  }

  private record(caller: AuthzCaller, action: string, id: string, data: JsonValue): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action: `workflow.${action}`,
      targetType: 'issue_status',
      targetId: id,
      data,
    })
  }
}
