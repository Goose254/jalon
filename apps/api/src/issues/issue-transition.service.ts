// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import { rejection } from './issue-conflicts.js'
import { IssueSubtaskService } from './issue-subtask.service.js'
import { IssueWriteRepo } from './issue-write.repo.js'
import { IssueRepo } from './issue.repo.js'
import type { ChangeOrigin, IssueView, JsonObject } from './issue.types.js'
import { coalescePlan } from './notification-coalesce.js'
import { mayTake } from './transition-access.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import { conflict, conflictWith } from '../authz/conflict.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'
import { toIssueEventData } from '../domain-events/issue-event-data.js'
import { toNotificationSource } from '../notifications/notification-source.js'
import { NotificationService } from '../notifications/notification.service.js'
import { IssueStatusRepo } from '../workflow/issue-status.repo.js'
import { TransitionRepo } from '../workflow/transition.repo.js'
import type { TransitionView } from '../workflow/workflow.types.js'

/** Issue d'un déplacement par une règle d'automatisation. */
export type RuleOutcome =
  'moved' | 'ticket_missing' | 'already_there' | 'from_done' | 'no_transition' | 'stale'

/** Un passage offert à l'appelant depuis le statut courant du ticket. */
export type AvailableTransition = {
  id: string
  name: string
  toStatus: { id: string; name: string; category: IssueStatusCategory }
}

/** Changements de statut d'un ticket : les passages offerts à l'appelant, et leur exécution revérifiée côté serveur. */
@Injectable()
export class IssueTransitionService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly writes: IssueWriteRepo,
    private readonly transitions: TransitionRepo,
    private readonly statuses: IssueStatusRepo,
    private readonly bindings: BindingRepo,
    private readonly authz: AuthzService,
    private readonly notifications: NotificationService,
    private readonly events: DomainEvents,
    private readonly subtasks: IssueSubtaskService,
  ) {}

  /** Les passages que l'appelant peut faire maintenant : ils partent du statut courant (ou de tous) et n'y reviennent pas. */
  async available(
    caller: AuthzCaller,
    projectId: string,
    number: number,
  ): Promise<AvailableTransition[]> {
    const issue = await this.require(projectId, number)
    const [keys, roleIds, leaving, statuses] = await Promise.all([
      this.authz.keysAt(caller, { projectId }),
      this.bindings.roleIdsOnProject(caller.userId, projectId),
      this.transitions.leavingStatus(projectId, issue.status.id),
      this.statuses.list(projectId),
    ])
    const byId = new Map(statuses.map((status) => [status.id, status]))

    return leaving.flatMap((transition) => {
      const target = byId.get(transition.toStatusId)
      if (
        target === undefined ||
        target.id === issue.status.id ||
        !mayTake(transition, keys, roleIds)
      ) {
        return []
      }

      return [
        {
          id: transition.id,
          name: transition.name,
          toStatus: { id: target.id, name: target.name, category: target.category },
        },
      ]
    })
  }

  /**
   * Fait passer le ticket par la transition. Dans l'ordre : transition inconnue du projet (404), appelant sans le
   * droit de l'emprunter (403), version périmée (409 `stale`), transition qui ne part pas du statut courant ou qui y
   * revient (409 `transition_not_allowed`).
   */
  async perform(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    input: {
      transitionId: string
      version: number
      confirmSubtasks?: boolean | undefined
      /** Notifications d'une action en lot : un destinataire n'en reçoit qu'une pour tout le lot. */
      coalesce?: Set<string> | undefined
    },
  ): Promise<IssueView> {
    const issue = await this.require(projectId, number)
    const transition = await this.transitions.find(projectId, input.transitionId)
    if (transition === null) {
      throw new NotFoundException()
    }
    const [keys, roleIds] = await Promise.all([
      this.authz.keysAt(caller, { projectId }),
      this.bindings.roleIdsOnProject(caller.userId, projectId),
    ])
    if (!mayTake(transition, keys, roleIds)) {
      throw new ForbiddenException()
    }
    if (issue.archivedAt !== null) {
      throw conflict('issue_archived')
    }
    if (input.version !== issue.version) {
      throw conflictWith('stale', { current: issue })
    }
    if (!this.leavesFrom(transition, issue.status.id)) {
      throw conflict('transition_not_allowed')
    }
    const target = await this.statuses.find(projectId, transition.toStatusId)
    if (target === null) {
      throw conflict('transition_not_allowed')
    }
    const cascade = await this.subtasks.guard(
      caller,
      projectId,
      issue,
      target,
      input.confirmSubtasks,
    )
    const plan = coalescePlan(
      await this.notifications.forStatusChange(projectId, issue.id, caller.userId),
      input.coalesce,
    )
    const event = (moved: IssueView): DomainEvent => ({
      name: 'issue.transitioned',
      projectId,
      actor: { kind: 'user', id: caller.userId },
      issue: toIssueEventData(moved),
    })
    const result = await this.writes.moveToStatus(projectId, issue.id, input.version, {
      from: { id: issue.status.id, name: issue.status.name },
      to: { id: target.id, name: target.name },
      actorId: caller.userId,
      notifications: plan,
      event,
    })
    switch (result.kind) {
      case 'done':
        await this.events.emit(event(result.issue), { recorded: true })
        await this.subtasks.cascade(caller, projectId, cascade, target)

        return result.issue
      case 'not_found':
        throw new NotFoundException()
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, issue.id) })
      case 'rejected':
        throw rejection(result.reason)
      default:
        throw conflict('transition_not_allowed')
    }
  }

  /**
   * Le changement de statut qui mène `issue` au statut `targetId`, pour une écriture qui le porte avec autre chose (le
   * déplacement d'une carte). Un statut inconnu du projet est une requête invalide ; aucune transition du statut
   * courant (ou de tous) vers la cible : 409 `transition_not_allowed` ; il en existe mais aucune que l'appelant peut
   * emprunter : 403. La version et l'écriture restent à la charge de l'appelant.
   */
  async routeTo(
    caller: AuthzCaller,
    projectId: string,
    issue: IssueView,
    targetId: string,
  ): Promise<{ from: { id: string; name: string }; to: { id: string; name: string } }> {
    const target = await this.statuses.find(projectId, targetId)
    if (target === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const [keys, roleIds, leaving] = await Promise.all([
      this.authz.keysAt(caller, { projectId }),
      this.bindings.roleIdsOnProject(caller.userId, projectId),
      this.transitions.leavingStatus(projectId, issue.status.id),
    ])
    const existing = leaving.filter(
      (transition) =>
        transition.toStatusId === target.id && this.leavesFrom(transition, issue.status.id),
    )
    if (existing.length === 0) {
      throw conflict('transition_not_allowed')
    }
    if (!existing.some((transition) => mayTake(transition, keys, roleIds))) {
      throw new ForbiddenException()
    }

    return {
      from: { id: issue.status.id, name: issue.status.name },
      to: { id: target.id, name: target.name },
    }
  }

  /**
   * Fait passer le ticket au statut cible pour une règle d'automatisation. Il n'y a pas d'appelant : la règle est
   * l'autorisation, donc ni clé ni rôle de transition à tenir, mais une transition doit exister depuis le statut courant.
   * Un ticket dans un statut terminé ne bouge que si la règle le permet. L'historique garde un auteur nul, et `source`
   * (une règle GitLab) ou `origin` (une règle d'automatisation du projet, que l'événement porte aussi). Rend ce qui
   * s'est passé ; une version périmée est relue une fois.
   */
  async performForRule(
    projectId: string,
    number: number,
    input: {
      targetStatusId: string
      fromDone: boolean
      source?: JsonObject
      origin?: ChangeOrigin
    },
  ): Promise<RuleOutcome> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const issue = await this.issues.findByNumber(projectId, number)
      if (issue === null) {
        return 'ticket_missing'
      }
      if (issue.status.id === input.targetStatusId) {
        return 'already_there'
      }
      if (issue.status.category === 'done' && !input.fromDone) {
        return 'from_done'
      }
      const target = await this.statuses.find(projectId, input.targetStatusId)
      const leaving = await this.transitions.leavingStatus(projectId, issue.status.id)
      if (
        target === null ||
        !leaving.some(
          (transition) =>
            transition.toStatusId === target.id && this.leavesFrom(transition, issue.status.id),
        )
      ) {
        return 'no_transition'
      }
      const plan = await this.notifications.forStatusChange(
        projectId,
        issue.id,
        null,
        input.source === undefined ? undefined : toNotificationSource(input.source, target.name),
      )
      const origin = input.origin
      const event = (moved: IssueView): DomainEvent => ({
        name: 'issue.transitioned',
        projectId,
        actor: null,
        ...(origin === undefined ? {} : { origin: { ruleId: origin.rule.id } }),
        issue: toIssueEventData(moved),
      })
      const result = await this.writes.moveToStatus(projectId, issue.id, issue.version, {
        from: { id: issue.status.id, name: issue.status.name },
        to: { id: target.id, name: target.name },
        actorId: null,
        ...(input.source === undefined ? {} : { source: input.source }),
        ...(origin === undefined ? {} : { origin }),
        notifications: plan,
        event,
      })
      if (result.kind === 'done') {
        await this.events.emit(event(result.issue), { recorded: true })

        return 'moved'
      }
      if (result.kind !== 'stale') {
        return 'ticket_missing'
      }
    }

    return 'stale'
  }

  private leavesFrom(transition: TransitionView, statusId: string): boolean {
    return (
      transition.toStatusId !== statusId &&
      (transition.fromStatusId === null || transition.fromStatusId === statusId)
    )
  }

  private async require(projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue
  }
}
