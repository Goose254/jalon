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
import { PageCommentRepo } from './page-comment.repo.js'
import type { PageCommentPage, PageCommentRecord, PageCommentView } from './page-comment.types.js'
import { decodeCursor, encodeCursor } from '../audit/audit-cursor.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { MENTIONS_MAX } from '../comments/comment.schemas.js'
import { PageNotificationService } from '../notifications/page-notification.service.js'
import type { PageRecipient } from '../notifications/page-notification.types.js'
import { PageService } from '../pages/page.service.js'

/**
 * Commentaires d'une page : lecture par pages, écriture par leur auteur, suppression par l'auteur ou un modérateur,
 * résolution par l'auteur ou un modérateur. Une mention d'un compte qui ne lit pas la page ne prévient personne et ne
 * change rien à la réponse.
 */
@Injectable()
export class PageCommentService {
  constructor(
    private readonly comments: PageCommentRepo,
    private readonly pages: PageService,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    private readonly notifications: PageNotificationService,
  ) {}

  /** Du plus ancien au plus récent ; `nextCursor` est celui du dernier commentaire servi quand il en reste. */
  async list(pageId: string, cursor: string | undefined, limit: number): Promise<PageCommentPage> {
    await this.pages.requireDocument(pageId)
    const after = cursor === undefined ? undefined : decodeCursor(cursor)
    if (after === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const rows = await this.comments.list(pageId, after, limit + 1)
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

  async create(caller: AuthzCaller, pageId: string, body: Document): Promise<PageCommentView> {
    const page = await this.pages.requireWritableDocument(pageId)
    const recipients = await this.notifications.recipients(
      pageId,
      caller.userId,
      this.mentions(body),
    )
    const created = await this.comments.create(pageId, caller.userId, body, recipients)
    await this.deliver(recipients, page.id, page.title, page.spaceId)

    return created
  }

  /** Seul l'auteur modifie son commentaire ; seules les mentions nouvelles préviennent. */
  async update(
    caller: AuthzCaller,
    pageId: string,
    commentId: string,
    body: Document,
  ): Promise<PageCommentView> {
    const page = await this.pages.requireWritableDocument(pageId)
    const current = await this.require(pageId, commentId)
    if (current.authorId !== caller.userId) {
      throw new ForbiddenException()
    }
    const before = new Set(mentionedUserIds(current.body))
    const fresh = this.mentions(body).filter((id) => !before.has(id))
    const recipients = await this.notifications.recipients(pageId, caller.userId, fresh)
    const updated = await this.comments.update(pageId, commentId, body, caller.userId, recipients)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.deliver(recipients, page.id, page.title, page.spaceId)

    return updated
  }

  /** L'auteur supprime le sien ; un autre compte doit détenir `page.comment.moderate`, et son geste est audité. */
  async remove(caller: AuthzCaller, pageId: string, commentId: string): Promise<void> {
    await this.pages.requireWritableDocument(pageId)
    const current = await this.require(pageId, commentId)
    const own = current.authorId === caller.userId
    if (!own && !(await this.moderates(caller, pageId))) {
      throw new ForbiddenException()
    }
    if (!(await this.comments.remove(pageId, commentId))) {
      throw new NotFoundException()
    }
    if (!own) {
      await this.audit.record({
        actorId: caller.userId,
        action: 'comment.moderate',
        targetType: 'page_comment',
        targetId: commentId,
        data: { pageId, authorId: current.authorId },
      })
    }
  }

  /** Résout (`resolved`) ou rouvre le commentaire : son auteur, ou un détenteur de `page.comment.moderate`. */
  async resolve(
    caller: AuthzCaller,
    pageId: string,
    commentId: string,
    resolved: boolean,
  ): Promise<PageCommentView> {
    await this.pages.requireWritableDocument(pageId)
    const current = await this.require(pageId, commentId)
    if (current.authorId !== caller.userId && !(await this.moderates(caller, pageId))) {
      throw new ForbiddenException()
    }
    const view = await this.comments.setResolved(pageId, commentId, resolved ? caller.userId : null)
    if (view === null) {
      throw new NotFoundException()
    }

    return view
  }

  private async moderates(caller: AuthzCaller, pageId: string): Promise<boolean> {
    return (await this.authz.pageKeys(caller, { pageId }))?.has('page.comment.moderate') === true
  }

  /** Les comptes mentionnés, en nombre borné. */
  private mentions(body: Document): string[] {
    const ids = mentionedUserIds(body)
    if (ids.length > MENTIONS_MAX) {
      throw new BadRequestException('Requête invalide.')
    }

    return ids
  }

  private async deliver(
    recipients: readonly PageRecipient[],
    id: string,
    title: string,
    spaceId: string,
  ): Promise<void> {
    if (recipients.length === 0) {
      return
    }
    await this.notifications.deliver(recipients, {
      id,
      title,
      spaceKey: await this.pages.spaceKey(spaceId),
    })
  }

  private async require(pageId: string, commentId: string): Promise<PageCommentRecord> {
    const comment = await this.comments.find(pageId, commentId)
    if (comment === null) {
      throw new NotFoundException()
    }

    return comment
  }
}
