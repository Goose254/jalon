// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { IssueMoveRepo } from './issue-move.repo.js'
import { planMove } from './move-plan.js'
import { MoveTargetRepo } from './move-target.repo.js'
import type { MoveIssueBody, MovePreviewBody } from './move.schemas.js'
import type { MovePlan, MoveTarget } from './move.types.js'
import { AuditService } from '../../audit/audit.service.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict, conflictWith } from '../../authz/conflict.js'
import { DomainEvents } from '../../domain-events/domain-events.service.js'
import { toIssueEventData } from '../../domain-events/issue-event-data.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import type { IssueView } from '../../issues/issue.types.js'
import { NotificationService } from '../../notifications/notification.service.js'
import { EMPTY_PLAN } from '../../notifications/notification.types.js'

type Prepared = { source: IssueView; tickets: IssueView[]; target: MoveTarget; plan: MovePlan }

/**
 * Déplacement d'un ticket dans un autre projet : l'aperçu (la correspondance, sans rien écrire) et l'écriture, qui
 * partagent le même calcul. Le ticket garde son identifiant, son historique, ses commentaires et ses pièces jointes ;
 * il reçoit une clé du projet de destination, l'ancienne continue de le désigner.
 */
@Injectable()
export class IssueMoveService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly targets: MoveTargetRepo,
    private readonly writes: IssueMoveRepo,
    private readonly authz: AuthzService,
    private readonly notifications: NotificationService,
    private readonly events: DomainEvents,
    private readonly audit: AuditService,
    private readonly viewer: IssueViewerService,
  ) {}

  /** La correspondance que le déplacement appliquerait, et ce qu'il laisserait de côté. */
  async preview(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: MovePreviewBody,
  ): Promise<MovePlan> {
    return (await this.prepare(caller, projectId, number, body)).plan
  }

  async move(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: MoveIssueBody,
  ): Promise<{ issue: IssueView; subtasks: IssueView[]; plan: MovePlan }> {
    const { source, tickets, target, plan } = await this.prepare(caller, projectId, number, body)
    if (plan.unmapped) {
      throw conflictWith('move_unmapped', { plan })
    }
    const missing = [...new Set(plan.tickets.flatMap((ticket) => ticket.missingRequired))]
    if (missing.length > 0) {
      throw conflictWith('required_field_missing', { fields: missing })
    }
    const dropped = plan.tickets.flatMap((ticket) =>
      ticket.dropped.map((value) => ({ ticket: ticket.key, ...value })),
    )
    if (dropped.length > 0 && body.confirmDrops !== true) {
      throw conflictWith('move_drops_values', { dropped })
    }
    if (body.version !== source.version) {
      throw conflictWith('stale', { current: source })
    }
    const readers = await this.watchersReading(tickets, target.project.id)
    const statusTo = plan.tickets[0]?.statusTo
    const notification =
      statusTo !== undefined &&
      statusTo !== null &&
      target.statuses.find((status) => status.id === statusTo)?.name !== source.status.name
        ? await this.notifications.forStatusChange(target.project.id, source.id, caller.userId)
        : EMPTY_PLAN
    const result = await this.writes.move({
      sourceProjectId: projectId,
      version: body.version,
      actorId: caller.userId,
      plan,
      before: tickets,
      keepWatchers: readers,
      statusNames: new Map(target.statuses.map((status) => [status.id, status.name])),
      typeNames: new Map(target.types.map((type) => [type.id, type.name])),
      notification,
    })
    switch (result.kind) {
      case 'moved':
        break
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, source.id) })
      case 'not_found':
        throw new NotFoundException()
      case 'sprint_closed':
        throw conflict('sprint_closed')
      case 'version_state':
        throw conflict('version_state')
    }
    for (const [index, moved] of result.issues.entries()) {
      await this.events.emit({
        name: 'issue.updated',
        projectId: target.project.id,
        actor: { kind: 'user', id: caller.userId },
        issue: toIssueEventData(moved),
        changedFields: index === 0 ? ['project', 'type', 'status'] : ['project'],
      })
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'issue.move',
      targetType: 'issue',
      targetId: source.id,
      data: {
        from: source.key,
        to: result.issues[0]?.key ?? null,
        fromProjectId: projectId,
        toProjectId: target.project.id,
        subtasks: result.issues.length - 1,
        droppedValues: dropped.length,
      },
    })
    const [first, ...rest] = await this.viewer.markAll(caller.userId, result.issues)

    return { issue: first as IssueView, subtasks: rest, plan }
  }

  /** Les droits sur les deux projets, puis la correspondance. Un projet de destination illisible n'existe pas. */
  private async prepare(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: MovePreviewBody,
  ): Promise<Prepared> {
    const source = await this.issues.findByNumber(projectId, number)
    if (source === null) {
      throw new NotFoundException()
    }
    if (source.type.isSubtask) {
      throw conflict('move_subtask')
    }
    if (body.targetProjectId === projectId) {
      throw conflict('move_same_project')
    }
    const keys = await this.authz.keysAt(caller, { projectId: body.targetProjectId })
    if (!keys.has('project.read')) {
      throw new NotFoundException()
    }
    if (!keys.has('issue.create')) {
      throw new ForbiddenException()
    }
    const target = await this.targets.find(body.targetProjectId)
    if (target === null) {
      throw new NotFoundException()
    }
    const tickets = [source, ...(await this.issues.subtasks(projectId, source.id))]
    const [sourceFields, targetFields, detachedChildren] = await Promise.all([
      this.targets.fields(projectId),
      this.targets.fields(target.project.id),
      source.type.isEpic ? this.targets.countPlainChildren(source.id) : Promise.resolve(0),
    ])
    const plan = planMove({
      tickets,
      sourceFields,
      targetFields,
      target,
      typeMap: body.typeMap ?? {},
      statusMap: body.statusMap ?? {},
      detachedChildren,
    })

    return { source, tickets, target, plan }
  }

  /** Les observateurs des tickets qui lisent le projet de destination : les autres cessent de les suivre. */
  private async watchersReading(
    tickets: readonly IssueView[],
    targetProjectId: string,
  ): Promise<string[]> {
    const watching = await this.issues.watcherIdsOf(tickets.map((ticket) => ticket.id))
    const kept: string[] = []
    for (const userId of watching) {
      if (await this.authz.canReadProject(userId, targetProjectId)) {
        kept.push(userId)
      }
    }

    return kept
  }
}
