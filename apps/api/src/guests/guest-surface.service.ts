// -- Imports bibliothèques --
import type { Readable } from 'node:stream'

import { parsePageDocument, referencedAttachmentIds } from '@jalon/editor'
import { GUEST_COMMENTS_PER_HOUR } from '@jalon/shared'
import type {
  GuestCommentView,
  GuestItemView,
  GuestMeView,
  GuestPageView,
  GuestPreferencesInput,
  GuestTicketView,
} from '@jalon/shared'
import { Inject, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { GuestAccountRepo } from './guest-account.repo.js'
import { GuestCommentReadRepo } from './guest-comment-read.repo.js'
import { guestCommentDocument, guestRenderOptions } from './guest-document.js'
import type { GuestRenderOptions } from './guest-document.js'
import { GuestReadRepo } from './guest-read.repo.js'
import type { GuestFileRow } from './guest-read.repo.js'
import {
  toGuestComment,
  toGuestItem,
  toGuestMe,
  toGuestPage,
  toGuestTicket,
} from './guest-views.js'
import { AttachmentStorage } from '../attachments/attachment-storage.js'
import { isInlineImage } from '../attachments/download.js'
import { AuditService } from '../audit/audit.service.js'
import { CommentRepo } from '../comments/comment.repo.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { LanguageService } from '../i18n/language.service.js'
import { messagesFor } from '../i18n/messages.js'
import { NotificationService } from '../notifications/notification.service.js'
import { RateLimitService, tooManyAttempts } from '../rate-limit/rate-limit.service.js'

const HOUR_MS = 60 * 60 * 1000

/**
 * Ce qu'un invité lit et écrit. Toute lecture passe par `GuestReadRepo`, qui part d'un partage de l'appelant ; tout ce
 * qui n'y mène pas répond 404, jamais 403, pour ne rien dire de ce qui existe.
 */
@Injectable()
export class GuestSurfaceService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly reads: GuestReadRepo,
    private readonly commentReads: GuestCommentReadRepo,
    private readonly accounts: GuestAccountRepo,
    private readonly commentRepo: CommentRepo,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    private readonly limits: RateLimitService,
    private readonly languages: LanguageService,
    private readonly storage: AttachmentStorage,
  ) {}

  async me(guestId: string): Promise<GuestMeView> {
    const row = await this.accounts.self(guestId)
    if (row === null) {
      throw new NotFoundException()
    }

    return toGuestMe(row, await this.languages.instance())
  }

  async updateMe(guestId: string, input: GuestPreferencesInput): Promise<GuestMeView> {
    const row = await this.accounts.updateSelf(guestId, {
      ...(input.language === undefined ? {} : { language: input.language }),
      ...(input.emails === undefined ? {} : { guestMail: input.emails }),
    })
    if (row === null) {
      throw new NotFoundException()
    }

    return toGuestMe(row, await this.languages.instance())
  }

  async items(guestId: string): Promise<GuestItemView[]> {
    const now = new Date()
    await this.recordExpired(guestId, now)

    return (await this.reads.items(guestId, now)).map(toGuestItem)
  }

  async ticket(guestId: string, shareId: string): Promise<GuestTicketView> {
    const now = new Date()
    await this.recordExpired(guestId, now)
    const row = await this.reads.ticket(guestId, shareId, now)
    if (row === null) {
      throw new NotFoundException()
    }

    return toGuestTicket(row, await this.render(guestId, `${row.projectKey}-${row.number}`))
  }

  async comments(guestId: string, shareId: string): Promise<GuestCommentView[]> {
    const read = await this.commentReads.comments(guestId, shareId, new Date())
    if (read === null) {
      throw new NotFoundException()
    }
    const render = await this.render(guestId, read.key)

    return read.rows.map((row) => toGuestComment(row, guestId, render))
  }

  /**
   * Un commentaire de l'invité, sur un partage de niveau `comment` : du texte seul, rangé en paragraphes, sans
   * mention, référence ni pièce jointe. Il est toujours visible des invités du ticket et prévient ceux qui
   * l'observent dans l'équipe, comme tout commentaire. Un invité ne modifie ni ne supprime ses commentaires.
   */
  async comment(guestId: string, shareId: string, text: string): Promise<GuestCommentView> {
    const now = new Date()
    const ticket = await this.reads.ticket(guestId, shareId, now)
    if (ticket === null || ticket.level !== 'comment') {
      throw new NotFoundException()
    }
    if (!(await this.limits.allow('guest-comment', guestId, GUEST_COMMENTS_PER_HOUR, HOUR_MS))) {
      throw tooManyAttempts()
    }
    const issue = await this.issueOf(ticket.projectKey, ticket.number, ticket.issueId)
    const plan = await this.notifications.forComment(issue.projectId, issue.id, guestId, [])
    const created = await this.commentRepo.create(
      issue.id,
      guestId,
      guestCommentDocument(text),
      [],
      plan,
      (comment) => ({
        name: 'issue.commented',
        projectId: issue.projectId,
        actor: { kind: 'user', id: guestId },
        issue: { id: issue.id, key: issue.key, number: issue.number },
        commentId: comment.id,
      }),
      undefined,
      { byGuest: true },
    )
    await this.notifications.deliver(plan, issue)
    await this.audit.record({
      actorId: guestId,
      action: 'guest.comment',
      targetType: 'comment',
      targetId: created.id,
      data: { issueId: issue.id, shareId },
    })

    return toGuestComment(
      {
        id: created.id,
        authorId: guestId,
        authorName: created.author?.displayName ?? null,
        byGuest: true,
        body: created.body,
        createdAt: created.createdAt,
      },
      guestId,
      await this.render(guestId, `${ticket.projectKey}-${ticket.number}`),
    )
  }

  async page(guestId: string, shareId: string): Promise<GuestPageView> {
    const now = new Date()
    await this.recordExpired(guestId, now)
    const row = await this.reads.page(guestId, shareId, now)
    if (row === null) {
      throw new NotFoundException()
    }

    return toGuestPage(row, await this.render(guestId, null))
  }

  /**
   * Une image de la page partagée : le fichier doit appartenir à cette page, y figurer comme image et être une image
   * raster ; sinon 404, comme pour un fichier inconnu.
   */
  async pageFile(
    guestId: string,
    shareId: string,
    fileId: string,
  ): Promise<{ record: GuestFileRow; stream: Readable }> {
    const now = new Date()
    const page = await this.reads.page(guestId, shareId, now)
    const record = page === null ? null : await this.reads.pageFile(guestId, shareId, fileId, now)
    if (
      page === null ||
      record === null ||
      !isInlineImage(record.contentType) ||
      !embeddedImages(page.content).has(record.id)
    ) {
      throw new NotFoundException()
    }

    return { record, stream: await this.storage.open(record.storageKey) }
  }

  /** Rendu dans la langue de l'invité ; `ownKey` est la clé du ticket partagé, `null` pour une page. */
  private async render(guestId: string, ownKey: string | null): Promise<GuestRenderOptions> {
    const me = await this.me(guestId)

    return guestRenderOptions(this.config.APP_ORIGIN, messagesFor(me.language), ownKey)
  }

  /** Audite une fois chaque partage de l'invité trouvé échu. */
  private async recordExpired(guestId: string, now: Date): Promise<void> {
    for (const shareId of await this.reads.noteExpired(guestId, now)) {
      await this.audit.record({
        actorId: null,
        action: 'guest.share_expired',
        targetType: 'guest_share',
        targetId: shareId,
        data: { guestId },
      })
    }
  }

  private async issueOf(
    projectKey: string,
    number: number,
    id: string,
  ): Promise<{ id: string; key: string; title: string; projectId: string; number: number }> {
    const issue = await this.reads.notifiedIssue(id)
    if (issue === null) {
      throw new NotFoundException()
    }

    return { ...issue, key: `${projectKey}-${number}`, number }
  }
}

/** Les pièces jointes qu'une page montre comme images ; aucune pour un contenu invalide. */
const embeddedImages = (content: unknown): Set<string> => {
  const parsed = parsePageDocument(content)

  return new Set(parsed.ok ? referencedAttachmentIds(parsed.document) : [])
}
