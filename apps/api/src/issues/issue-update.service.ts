// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { mayChange, mayEdit } from './issue-access.js'
import { rejection } from './issue-conflicts.js'
import { buildChanges, changedFields, toFields } from './issue-diff.js'
import type { ResolvedRefs } from './issue-diff.js'
import { IssueRefsService } from './issue-refs.service.js'
import { IssueWriteRepo } from './issue-write.repo.js'
import { IssueRepo } from './issue.repo.js'
import type { UpdateIssueBody } from './issue.schemas.js'
import type { IssueView } from './issue.types.js'
import { coalescePlan } from './notification-coalesce.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { conflictWith } from '../authz/conflict.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'
import { toIssueEventData } from '../domain-events/issue-event-data.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { NotificationService } from '../notifications/notification.service.js'
import { EMPTY_PLAN } from '../notifications/notification.types.js'

/** Modification d'un ticket : droits par champ, version attendue, historique écrit avec le changement. */
@Injectable()
export class IssueUpdateService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly writes: IssueWriteRepo,
    private readonly refs: IssueRefsService,
    private readonly authz: AuthzService,
    private readonly values: CustomValuesService,
    private readonly notifications: NotificationService,
    private readonly events: DomainEvents,
  ) {}

  /**
   * Applique les champs qui diffèrent du ticket. Un champ que l'appelant n'a pas le droit de changer refuse tout le
   * corps (403) ; une version périmée répond 409 avec le ticket courant ; sans différence, rien n'est écrit. `coalesce`
   * est la liste des comptes déjà prévenus par l'action en lot dont fait partie l'écriture.
   */
  async update(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: UpdateIssueBody,
    coalesce?: Set<string>,
  ): Promise<IssueView> {
    const current = await this.issues.findByNumber(projectId, number)
    if (current === null) {
      throw new NotFoundException()
    }
    const changed = changedFields(current, body)
    const keys = await this.authz.keysAt(caller, { projectId })
    const touchesCustom = body.custom !== undefined && Object.keys(body.custom).length > 0
    if (
      !mayChange(keys, caller.userId, current, changed, body.assigneeId) ||
      (touchesCustom && !mayEdit(keys, caller.userId, current))
    ) {
      throw new ForbiddenException()
    }
    if (body.version !== current.version) {
      throw conflictWith('stale', { current })
    }
    const resolved = await this.resolve(projectId, body, changed)
    const custom = await this.values.forUpdate(
      projectId,
      current.id,
      body.typeId ?? current.type.id,
      changed.includes('type'),
      body.custom,
    )
    if (changed.length === 0 && (custom === null || custom.rows.length === 0)) {
      return current
    }
    const plan = changed.includes('assignee')
      ? coalescePlan(
          await this.notifications.forAssignment(projectId, caller.userId, body.assigneeId),
          coalesce,
        )
      : EMPTY_PLAN
    const result = await this.writes.update(projectId, current.id, body.version, {
      fields: toFields(body, changed),
      ...(changed.includes('labels') && body.labels !== undefined ? { labels: body.labels } : {}),
      ...(custom === null || custom.rows.length === 0 ? {} : { custom: custom.stored }),
      rows: [...buildChanges(current, body, resolved, changed), ...(custom?.rows ?? [])],
      actorId: caller.userId,
      notifications: plan,
    })
    switch (result.kind) {
      case 'done':
        await this.notifications.deliver(plan, result.issue)
        await this.events.emit({
          name: 'issue.updated',
          projectId,
          actor: { kind: 'user', id: caller.userId },
          issue: toIssueEventData(result.issue),
          changedFields: [...changed, ...((custom?.rows.length ?? 0) > 0 ? ['custom'] : [])],
        })

        return result.issue
      case 'not_found':
        throw new NotFoundException()
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, current.id) })
      default:
        throw rejection(result.reason)
    }
  }

  private async resolve(
    projectId: string,
    body: UpdateIssueBody,
    changed: readonly string[],
  ): Promise<ResolvedRefs> {
    const resolved: ResolvedRefs = {}
    if (changed.includes('type') && body.typeId !== undefined) {
      resolved.type = await this.refs.type(projectId, body.typeId)
    }
    if (changed.includes('assignee')) {
      resolved.assignee =
        body.assigneeId == null ? null : await this.refs.assignee(projectId, body.assigneeId)
    }
    if (changed.includes('parent')) {
      resolved.parent =
        body.parentId == null ? null : await this.refs.parent(projectId, body.parentId)
    }
    if (changed.includes('sprint')) {
      resolved.sprint =
        body.sprintId == null ? null : await this.refs.sprint(projectId, body.sprintId)
    }
    if (changed.includes('fixVersion')) {
      resolved.fixVersion =
        body.fixVersionId == null ? null : await this.refs.fixVersion(projectId, body.fixVersionId)
    }

    return resolved
  }
}
