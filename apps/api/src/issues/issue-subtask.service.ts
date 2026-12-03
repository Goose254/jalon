// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { IssueWriteRepo } from './issue-write.repo.js'
import { IssueRepo } from './issue.repo.js'
import type { IssueView } from './issue.types.js'
import { mayTake } from './transition-access.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import { conflictWith } from '../authz/conflict.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'
import { toIssueEventData } from '../domain-events/issue-event-data.js'
import { NotificationService } from '../notifications/notification.service.js'
import { IssueStatusRepo } from '../workflow/issue-status.repo.js'
import { TransitionRepo } from '../workflow/transition.repo.js'

type Target = { id: string; name: string; category: IssueStatusCategory }

/**
 * Sous-tâches et statut du parent : un ticket ne passe pas à un statut terminé tant qu'une de ses sous-tâches ne l'est
 * pas, sauf si la personne le confirme et que le workflow lui permet de faire passer chacune au même statut.
 */
@Injectable()
export class IssueSubtaskService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly writes: IssueWriteRepo,
    private readonly transitions: TransitionRepo,
    private readonly statuses: IssueStatusRepo,
    private readonly bindings: BindingRepo,
    private readonly authz: AuthzService,
    private readonly notifications: NotificationService,
    private readonly events: DomainEvents,
  ) {}

  /** Le statut du projet, avec sa catégorie ; une requête invalide quand il n'existe pas. */
  async statusOf(projectId: string, statusId: string): Promise<Target> {
    const status = await this.statuses.find(projectId, statusId)
    if (status === null) {
      throw new BadRequestException('Requête invalide.')
    }

    return status
  }

  /**
   * Vérifie qu'`issue` peut passer au statut `target` : 409 `subtasks_not_done` avec le nombre de sous-tâches ouvertes
   * et `cascade` (la confirmation est-elle possible) tant que la personne ne confirme pas ou ne le peut pas. Rend les
   * sous-tâches à faire passer après le parent.
   */
  async guard(
    caller: AuthzCaller,
    projectId: string,
    issue: IssueView,
    target: Target,
    confirm: boolean | undefined,
  ): Promise<IssueView[]> {
    if (target.category !== 'done' || issue.subtaskCount === issue.subtaskDone) {
      return []
    }
    const open = await this.issues.openSubtasks(projectId, issue.id)
    if (open.length === 0) {
      return []
    }
    const [keys, roleIds] = await Promise.all([
      this.authz.keysAt(caller, { projectId }),
      this.bindings.roleIdsOnProject(caller.userId, projectId),
    ])
    const reach = await Promise.all(
      open.map(async (subtask) =>
        (await this.transitions.leavingStatus(projectId, subtask.status.id)).some(
          (transition) =>
            transition.toStatusId === target.id &&
            transition.toStatusId !== subtask.status.id &&
            (transition.fromStatusId === null || transition.fromStatusId === subtask.status.id) &&
            mayTake(transition, keys, roleIds),
        ),
      ),
    )
    const cascade = reach.every(Boolean)
    if (confirm !== true || !cascade) {
      throw conflictWith('subtasks_not_done', {
        openSubtasks: open.length,
        cascade,
        target: { id: target.id, name: target.name },
        subtasks: open.slice(0, 10).map((subtask) => ({ key: subtask.key, title: subtask.title })),
      })
    }

    return open
  }

  /** Fait passer les sous-tâches ouvertes au statut de leur parent, chacune avec son historique et ses notifications. */
  async cascade(
    caller: AuthzCaller,
    projectId: string,
    subtasks: readonly IssueView[],
    target: { id: string; name: string },
  ): Promise<void> {
    for (const subtask of subtasks) {
      const plan = await this.notifications.forStatusChange(projectId, subtask.id, caller.userId)
      const event = (moved: IssueView): DomainEvent => ({
        name: 'issue.transitioned',
        projectId,
        actor: { kind: 'user', id: caller.userId },
        issue: toIssueEventData(moved),
      })
      const result = await this.writes.moveToStatus(projectId, subtask.id, subtask.version, {
        from: { id: subtask.status.id, name: subtask.status.name },
        to: { id: target.id, name: target.name },
        actorId: caller.userId,
        notifications: plan,
        event,
      })
      if (result.kind === 'done') {
        await this.events.emit(event(result.issue), { recorded: true })
      }
    }
  }
}
