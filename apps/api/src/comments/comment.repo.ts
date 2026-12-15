// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import { COMMENT_GUEST_VISIBILITY_FIELD } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { CommentRecord, CommentView } from './comment.types.js'
import type { AuditCursor } from '../audit/audit.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'
import type { UserRefRow } from '../identity/user-ref.js'
import { readChangeOrigin } from '../issues/issue-data.repo.js'
import type { RecordedOrigin } from '../issues/issue.types.js'
import { insertNotifications } from '../notifications/notification.repo.js'
import { EMPTY_PLAN } from '../notifications/notification.types.js'
import type { NotificationPlan } from '../notifications/notification.types.js'
import { OutboxWriter } from '../outbox/outbox-writer.repo.js'
import { indexComments } from '../search/search-index.repo.js'
import { addWatchers } from '../watchers/watcher.repo.js'

/**
 * Verrouille la ligne du commentaire pour la transaction : une modification du texte et un changement de visibilité
 * arrivés ensemble se suivent, et la visibilité se décide toujours sur le texte en place.
 */
const lockComment = async (tx: Prisma.TransactionClient, id: string): Promise<void> => {
  await tx.$queryRaw`SELECT 1 FROM "issue_comment" WHERE "id" = ${id}::uuid FOR UPDATE`
}

/** Ligne d'historique du ticket : un commentaire rendu visible des invités, ou redevenu interne (geste ou modification). */
const recordVisibility = async (
  tx: Prisma.TransactionClient,
  issueId: string,
  actorId: string,
  commentId: string,
  visible: boolean,
  cause: 'set' | 'edited',
): Promise<void> => {
  await tx.issueChange.create({
    data: {
      issueId,
      actorId,
      field: COMMENT_GUEST_VISIBILITY_FIELD,
      before: !visible,
      after: { commentId, visible, cause },
    },
  })
}

const SELECT = {
  id: true,
  body: true,
  origin: true,
  createdAt: true,
  editedAt: true,
  guestVisible: true,
  byGuest: true,
  author: { select: USER_REF_SELECT },
} as const

type Row = {
  id: string
  body: unknown
  origin: unknown
  createdAt: Date
  editedAt: Date | null
  guestVisible: boolean
  byGuest: boolean
  author: UserRefRow | null
}

const toView = ({ origin: stored, ...row }: Row): CommentView => {
  const origin = readChangeOrigin(stored)

  return {
    ...row,
    body: row.body as Document,
    author: toUserRefOrNull(row.author),
    ...(origin === undefined ? {} : { origin }),
  }
}

/** Commentaires d'un ticket. Ceux qui commentent ou sont mentionnés deviennent observateurs dans la même transaction. */
@Injectable()
export class CommentRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWriter,
  ) {}

  /** Du plus ancien au plus récent, à partir du curseur ; `limit` lignes au plus. */
  async list(
    issueId: string,
    after: AuditCursor | undefined,
    limit: number,
  ): Promise<CommentView[]> {
    const rows = await this.prisma.issueComment.findMany({
      where:
        after === undefined
          ? { issueId }
          : {
              issueId,
              OR: [
                { createdAt: { gt: after.createdAt } },
                { createdAt: after.createdAt, id: { gt: after.id } },
              ],
            },
      select: SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    })

    return rows.map(toView)
  }

  async find(issueId: string, id: string): Promise<CommentRecord | null> {
    const row = await this.prisma.issueComment.findFirst({
      where: { id, issueId },
      select: { id: true, authorId: true, body: true, guestVisible: true, byGuest: true },
    })

    return row === null ? null : { ...row, body: row.body as Document }
  }

  /**
   * `authorId` est nul pour un commentaire d'une règle d'automatisation, que `origin` nomme. Un invité n'observe
   * jamais un ticket : son commentaire (`byGuest`, toujours visible des invités) ne l'ajoute pas aux observateurs.
   */
  async create(
    issueId: string,
    authorId: string | null,
    body: Document,
    mentioned: readonly string[],
    notifications: NotificationPlan = EMPTY_PLAN,
    event?: (comment: CommentView) => DomainEvent,
    origin?: RecordedOrigin,
    guest: { visible?: boolean; byGuest?: boolean } = {},
  ): Promise<CommentView> {
    const byGuest = guest.byGuest === true

    return this.outbox.transaction(async (tx) => {
      const row = await tx.issueComment.create({
        data: {
          issueId,
          authorId,
          body: body as Prisma.InputJsonObject,
          byGuest,
          guestVisible: byGuest || guest.visible === true,
          ...(origin === undefined ? {} : { origin: origin as Prisma.InputJsonObject }),
        },
        select: SELECT,
      })
      await addWatchers(tx, issueId, byGuest ? mentioned : [authorId, ...mentioned])
      await indexComments(tx, issueId)
      await insertNotifications(tx, issueId, authorId, notifications)
      const created = toView(row)
      if (event !== undefined) {
        await this.outbox.write(tx, event(created))
      }

      return created
    })
  }

  /**
   * Remplace le corps et date la modification ; `null` quand le commentaire n'existe plus. Un commentaire de l'équipe
   * visible des invités redevient interne dans la même transaction, avec sa ligne d'historique : les invités ne
   * lisent jamais un texte que personne n'a rendu visible. `reset` le dit.
   */
  async update(
    issueId: string,
    id: string,
    body: Document,
    mentioned: readonly string[],
    actorId: string,
    notifications: NotificationPlan = EMPTY_PLAN,
  ): Promise<{ view: CommentView; reset: boolean } | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockComment(tx, id)
      const current = await tx.issueComment.findFirst({
        where: { id, issueId },
        select: { guestVisible: true, byGuest: true },
      })
      if (current === null) {
        return null
      }
      const reset = current.guestVisible && !current.byGuest
      await tx.issueComment.update({
        where: { id },
        data: {
          body: body as Prisma.InputJsonObject,
          editedAt: new Date(),
          ...(reset ? { guestVisible: false } : {}),
        },
      })
      if (reset) {
        await recordVisibility(tx, issueId, actorId, id, false, 'edited')
      }
      await addWatchers(tx, issueId, mentioned)
      await indexComments(tx, issueId)
      await insertNotifications(tx, issueId, actorId, notifications)
      const view = toView(
        await tx.issueComment.findUniqueOrThrow({ where: { id }, select: SELECT }),
      )

      return { view, reset }
    })
  }

  /** Rend le commentaire d'un membre visible ou non des invités ; `null` quand il n'existe plus ou est d'un invité. */
  async setGuestVisible(
    issueId: string,
    id: string,
    visible: boolean,
    actorId: string,
  ): Promise<CommentView | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockComment(tx, id)
      const current = await tx.issueComment.findFirst({
        where: { id, issueId, byGuest: false },
        select: { guestVisible: true },
      })
      if (current === null) {
        return null
      }
      if (current.guestVisible !== visible) {
        await tx.issueComment.update({ where: { id }, data: { guestVisible: visible } })
        await recordVisibility(tx, issueId, actorId, id, visible, 'set')
      }

      return toView(await tx.issueComment.findUniqueOrThrow({ where: { id }, select: SELECT }))
    })
  }

  /** `false` quand le commentaire n'existe plus. */
  async remove(issueId: string, id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.issueComment.deleteMany({ where: { id, issueId } })
      await indexComments(tx, issueId)

      return removed.count > 0
    })
  }
}
