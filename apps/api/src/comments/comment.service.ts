// -- Imports bibliothèques --
import { mentionedUserIds } from '@jalon/editor'
import type { Document } from '@jalon/editor'
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import { CommentRepo } from './comment.repo.js'
import { MENTIONS_MAX } from './comment.schemas.js'
import type { CommentEditView, CommentRecord, CommentView } from './comment.types.js'
import { decodeCursor, encodeCursor } from '../audit/audit-cursor.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { toIssueRef } from '../domain-events/issue-event-data.js'
import { GuestMailService } from '../guests/guest-mail.service.js'
import { GuestScopeRepo } from '../guests/guest-scope.repo.js'
import { IssueRefsService } from '../issues/issue-refs.service.js'
import { IssueRepo } from '../issues/issue.repo.js'
import type { IssueView, MailOrigin } from '../issues/issue.types.js'
import { NotificationService } from '../notifications/notification.service.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

export type CommentPage = { comments: CommentView[]; nextCursor: string | null }

/** Commentaires d'un ticket : lecture par pages, écriture par leur auteur, suppression par l'auteur ou un modérateur. */
@Injectable()
export class CommentService {
  constructor(
    private readonly comments: CommentRepo,
    private readonly issues: IssueRepo,
    private readonly refs: IssueRefsService,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly guestShares: GuestScopeRepo,
    private readonly guestMail: GuestMailService,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  /** Du plus ancien au plus récent ; `nextCursor` est celui du dernier commentaire servi quand il en reste. */
  async list(
    projectId: string,
    number: number,
    cursor: string | undefined,
    limit: number,
  ): Promise<CommentPage> {
    const issueId = (await this.issue(projectId, number)).id
    const after = cursor === undefined ? undefined : decodeCursor(cursor)
    if (after === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const rows = await this.comments.list(issueId, after, limit + 1)
    const comments = rows.slice(0, limit)
    const last = comments.at(-1)

    return {
      comments,
      nextCursor:
        rows.length > limit && last !== undefined
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    }
  }

  /**
   * Un commentaire n'est visible des invités que sur demande explicite (`guestVisible`), qui exige
   * `project.guests.manage` et un partage vivant du ticket ; sans elle, il reste interne. `origin` marque une réponse
   * reçue par courriel.
   */
  async create(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: Document,
    options: { guestVisible?: boolean; origin?: MailOrigin } = {},
  ): Promise<CommentView> {
    const issue = await this.writable(projectId, number)
    const guestVisible = options.guestVisible === true
    if (guestVisible) {
      await this.requireGuestAudience(caller, projectId, issue.id)
    }
    const mentioned = await this.mentions(projectId, body)
    const plan = await this.notifications.forComment(projectId, issue.id, caller.userId, mentioned)
    const created = await this.comments.create(
      issue.id,
      caller.userId,
      body,
      mentioned,
      plan,
      (comment) => ({
        name: 'issue.commented',
        projectId,
        actor: { kind: 'user', id: caller.userId },
        issue: toIssueRef(issue),
        commentId: comment.id,
      }),
      options.origin,
      { visible: guestVisible },
    )
    await this.notifications.deliver(plan, issue)
    if (guestVisible) {
      await this.guestMail.commentVisible(issue, created.body)
    }

    return created
  }

  /**
   * Rend le commentaire d'un membre visible ou non des invités du ticket ; le geste est audité. Le commentaire d'un
   * invité reste toujours visible des invités.
   */
  async setGuestVisible(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    commentId: string,
    visible: boolean,
  ): Promise<CommentView> {
    const issue = await this.writable(projectId, number)
    const current = await this.require(issue.id, commentId)
    if (current.byGuest) {
      throw conflict('guest_comment_fixed')
    }
    if (visible) {
      await this.requireGuestAudience(caller, projectId, issue.id)
    }
    const updated = await this.comments.setGuestVisible(issue.id, commentId, visible, caller.userId)
    if (updated === null) {
      throw new NotFoundException()
    }
    if (current.guestVisible !== visible) {
      await this.audit.record({
        actorId: caller.userId,
        action: 'guest.comment_visibility',
        targetType: 'comment',
        targetId: commentId,
        data: { projectId, issueId: issue.id, visible },
      })
      if (visible) {
        await this.guestMail.commentVisible(issue, updated.body)
      }
    }

    return updated
  }

  /**
   * Seul l'auteur modifie son commentaire ; la date de modification est posée à chaque écriture. Un commentaire de
   * l'équipe visible des invités redevient interne (audité, sans courriel) : qui détient la clé le rend visible à nouveau.
   */
  async update(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    commentId: string,
    body: Document,
  ): Promise<CommentEditView> {
    const issue = await this.writable(projectId, number)
    const current = await this.require(issue.id, commentId)
    if (current.authorId !== caller.userId) {
      throw new ForbiddenException()
    }
    const mentioned = await this.mentions(projectId, body)
    const before = new Set(mentionedUserIds(current.body))
    const plan = await this.notifications.forMentions(
      projectId,
      caller.userId,
      mentioned.filter((id) => !before.has(id)),
    )
    const updated = await this.comments.update(
      issue.id,
      commentId,
      body,
      mentioned,
      caller.userId,
      plan,
    )
    if (updated === null) {
      throw new NotFoundException()
    }
    if (updated.reset) {
      await this.audit.record({
        actorId: caller.userId,
        action: 'guest.comment_visibility',
        targetType: 'comment',
        targetId: commentId,
        data: { projectId, issueId: issue.id, visible: false, cause: 'edited' },
      })
    }
    await this.notifications.deliver(plan, issue)

    return { ...updated.view, guestVisibilityReset: updated.reset }
  }

  /** L'auteur supprime le sien ; un autre compte doit détenir `issue.comment.moderate`, et son geste est audité. */
  async remove(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    commentId: string,
  ): Promise<void> {
    const issueId = (await this.writable(projectId, number)).id
    const current = await this.require(issueId, commentId)
    const own = current.authorId === caller.userId
    if (!own && !(await this.authz.can(caller, 'issue.comment.moderate', { projectId }))) {
      throw new ForbiddenException()
    }
    if (!(await this.comments.remove(issueId, commentId))) {
      throw new NotFoundException()
    }
    if (!own) {
      await this.audit.record({
        actorId: caller.userId,
        action: 'comment.moderate',
        targetType: 'comment',
        targetId: commentId,
        data: { projectId, issueId, authorId: current.authorId },
      })
    }
  }

  /** Montrer aux invités exige la clé de gestion des invités et au moins un partage vivant du ticket. */
  private async requireGuestAudience(
    caller: AuthzCaller,
    projectId: string,
    issueId: string,
  ): Promise<void> {
    if (!(await this.authz.can(caller, 'project.guests.manage', { projectId }))) {
      throw new ForbiddenException()
    }
    const live =
      (await this.guestSwitch.enabled()) &&
      (await this.guestShares.liveCount({ kind: 'issue', issueId, projectId }, new Date())) > 0
    if (!live) {
      throw conflict('no_guest_share')
    }
  }

  /** Les comptes mentionnés doivent être actifs et lire le projet ; sinon le commentaire est refusé en entier. */
  private async mentions(projectId: string, body: Document): Promise<string[]> {
    const ids = mentionedUserIds(body)
    if (ids.length > MENTIONS_MAX) {
      throw new BadRequestException('Requête invalide.')
    }
    await Promise.all(ids.map((id) => this.refs.activeReader(projectId, id)))

    return ids
  }

  private async require(issueId: string, commentId: string): Promise<CommentRecord> {
    const comment = await this.comments.find(issueId, commentId)
    if (comment === null) {
      throw new NotFoundException()
    }

    return comment
  }

  private async issue(projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue
  }

  /** Le ticket quand il accepte une écriture : un ticket archivé n'en reçoit plus, commentaires compris. */
  private async writable(projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issue(projectId, number)
    if (issue.archivedAt !== null) {
      throw conflict('issue_archived')
    }

    return issue
  }
}
