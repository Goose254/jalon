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
import { conflict, conflictWith } from '../authz/conflict.js'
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
    const patch = await this.withoutStaleColor(projectId, current, body)
    const changed = changedFields(current, patch)
    const keys = await this.authz.keysAt(caller, { projectId })
    const touchesCustom = patch.custom !== undefined && Object.keys(patch.custom).length > 0
    if (
      !mayChange(keys, caller.userId, current, changed, patch.assigneeId) ||
      (touchesCustom && !mayEdit(keys, caller.userId, current))
    ) {
      throw new ForbiddenException()
    }
    if (current.archivedAt !== null) {
      throw conflict('issue_archived')
    }
    if (patch.version !== current.version) {
      throw conflictWith('stale', { current })
    }
    const resolved = await this.resolve(projectId, patch, changed)
    const custom = await this.values.forUpdate(
      projectId,
      current.id,
      patch.typeId ?? current.type.id,
      changed.includes('type'),
      patch.custom,
    )
    if (changed.length === 0 && (custom === null || custom.rows.length === 0)) {
      return current
    }
    const plan = changed.includes('assignee')
      ? coalescePlan(
          await this.notifications.forAssignment(projectId, caller.userId, patch.assigneeId),
          coalesce,
        )
      : EMPTY_PLAN
    const result = await this.writes.update(projectId, current.id, patch.version, {
      fields: toFields(patch, changed),
      ...(changed.includes('labels') && patch.labels !== undefined ? { labels: patch.labels } : {}),
      ...(custom === null || custom.rows.length === 0 ? {} : { custom: custom.stored }),
      rows: [...buildChanges(current, patch, resolved, changed), ...(custom?.rows ?? [])],
      actorId: caller.userId,
      notifications: plan,
      event: (issue) => ({
        name: 'issue.updated',
        projectId,
        actor: { kind: 'user', id: caller.userId },
        issue: toIssueEventData(issue),
        changedFields: [...changed, ...((custom?.rows.length ?? 0) > 0 ? ['custom'] : [])],
      }),
    })
    switch (result.kind) {
      case 'done':
        await this.notifications.deliver(plan, result.issue)

        return result.issue
      case 'not_found':
        throw new NotFoundException()
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, current.id) })
      default:
        throw rejection(result.reason)
    }
  }

  /**
   * Un epic qui passe à un type qui n'en est pas un perd sa couleur, avec sa ligne d'historique ; un corps qui pose
   * lui-même une couleur est gardé tel quel, et l'écriture le refuse si le type n'est pas un epic.
   */
  private async withoutStaleColor(
    projectId: string,
    current: IssueView,
    body: UpdateIssueBody,
  ): Promise<UpdateIssueBody> {
    if (
      body.typeId === undefined ||
      body.typeId === current.type.id ||
      body.epicColor !== undefined ||
      current.epicColor === null ||
      (await this.refs.isEpicType(projectId, body.typeId))
    ) {
      return body
    }

    return { ...body, epicColor: null }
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
