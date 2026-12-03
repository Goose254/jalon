// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { BoardMoveRepo } from './board-move.repo.js'
import { BoardRepo } from './board.repo.js'
import type { BoardQuery, MoveCardBody } from './board.schemas.js'
import type { BoardView } from './board.types.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict, conflictWith } from '../../authz/conflict.js'
import type { DomainEvent } from '../../domain-events/domain-event.types.js'
import { DomainEvents } from '../../domain-events/domain-events.service.js'
import { toIssueEventData } from '../../domain-events/issue-event-data.js'
import { rejection } from '../../issues/issue-conflicts.js'
import { IssueSubtaskService } from '../../issues/issue-subtask.service.js'
import { IssueTransitionService } from '../../issues/issue-transition.service.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import type { IssueView } from '../../issues/issue.types.js'
import { NotificationService } from '../../notifications/notification.service.js'
import { EMPTY_PLAN } from '../../notifications/notification.types.js'
import { placementOf } from '../rank/rank.schemas.js'

/** Le tableau du projet : sa lecture, et le déplacement d'une carte qui respecte les transitions du workflow. */
@Injectable()
export class BoardService {
  constructor(
    private readonly board: BoardRepo,
    private readonly moves: BoardMoveRepo,
    private readonly issues: IssueRepo,
    private readonly transitions: IssueTransitionService,
    private readonly subtasks: IssueSubtaskService,
    private readonly notifications: NotificationService,
    private readonly authz: AuthzService,
    private readonly viewer: IssueViewerService,
    private readonly events: DomainEvents,
  ) {}

  async read(caller: AuthzCaller, projectId: string, filter: BoardQuery): Promise<BoardView> {
    const view = await this.board.read(projectId, caller.userId, filter)
    const marked = await this.viewer.markAll(
      caller.userId,
      view.columns.flatMap((column) => column.issues),
    )
    let offset = 0

    return {
      ...view,
      columns: view.columns.map((column) => {
        const issues = marked.slice(offset, offset + column.issues.length)
        offset += column.issues.length

        return { ...column, issues }
      }),
    }
  }

  /**
   * Met la carte dans la colonne `statusId`, à la place demandée (le bas sans précision). Vers un autre statut, la
   * transition est celle d'un changement de statut ordinaire : aucune n'existe (409 `transition_not_allowed`), aucune
   * n'est ouverte à l'appelant (403). Dans la même colonne, c'est un classement : `issue.edit.any`.
   */
  async move(caller: AuthzCaller, projectId: string, body: MoveCardBody): Promise<IssueView> {
    const current = await this.issues.findById(projectId, body.issueId)
    if (current === null) {
      throw new NotFoundException()
    }
    const route =
      body.statusId === current.status.id
        ? null
        : await this.transitions.routeTo(caller, projectId, current, body.statusId)
    if (route === null && !(await this.authz.keysAt(caller, { projectId })).has('issue.edit.any')) {
      throw new ForbiddenException()
    }
    if (current.archivedAt !== null) {
      throw conflict('issue_archived')
    }
    if (body.version !== current.version) {
      throw conflictWith('stale', { current })
    }
    const cascade =
      route === null
        ? []
        : await this.subtasks.guard(
            caller,
            projectId,
            current,
            await this.subtasks.statusOf(projectId, route.to.id),
            body.confirmSubtasks,
          )
    const plan =
      route === null
        ? EMPTY_PLAN
        : await this.notifications.forStatusChange(projectId, current.id, caller.userId)
    const event = (moved: IssueView): DomainEvent => ({
      name: 'issue.transitioned',
      projectId,
      actor: { kind: 'user', id: caller.userId },
      issue: toIssueEventData(moved),
    })
    const result = await this.moves.move(projectId, current.id, body.version, {
      route,
      placement: placementOf(body, { at: 'bottom' }),
      statusId: body.statusId,
      actorId: caller.userId,
      notifications: plan,
      ...(route === null ? {} : { event }),
    })
    switch (result.kind) {
      case 'done':
        if (route !== null) {
          await this.events.emit(event(result.issue), { recorded: true })
          await this.subtasks.cascade(caller, projectId, cascade, route.to)
        }

        return this.viewer.mark(caller.userId, result.issue)
      case 'not_found':
        throw new NotFoundException()
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, current.id) })
      case 'status_gone':
        throw conflict('transition_not_allowed')
      default:
        throw rejection(result.reason)
    }
  }
}
