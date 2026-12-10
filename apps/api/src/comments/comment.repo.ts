// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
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
import type { ChangeOrigin } from '../issues/issue.types.js'
import { insertNotifications } from '../notifications/notification.repo.js'
import { EMPTY_PLAN } from '../notifications/notification.types.js'
import type { NotificationPlan } from '../notifications/notification.types.js'
import { OutboxWriter } from '../outbox/outbox-writer.repo.js'
import { indexComments } from '../search/search-index.repo.js'
import { addWatchers } from '../watchers/watcher.repo.js'

const SELECT = {
  id: true,
  body: true,
  origin: true,
  createdAt: true,
  editedAt: true,
  author: { select: USER_REF_SELECT },
} as const

type Row = {
  id: string
  body: unknown
  origin: unknown
  createdAt: Date
  editedAt: Date | null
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
      select: { id: true, authorId: true, body: true },
    })

    return row === null ? null : { id: row.id, authorId: row.authorId, body: row.body as Document }
  }

  /** `authorId` est nul pour un commentaire d'une règle d'automatisation, que `origin` nomme. */
  async create(
    issueId: string,
    authorId: string | null,
    body: Document,
    mentioned: readonly string[],
    notifications: NotificationPlan = EMPTY_PLAN,
    event?: (comment: CommentView) => DomainEvent,
    origin?: ChangeOrigin,
  ): Promise<CommentView> {
    return this.outbox.transaction(async (tx) => {
      const row = await tx.issueComment.create({
        data: {
          issueId,
          authorId,
          body: body as Prisma.InputJsonObject,
          ...(origin === undefined ? {} : { origin: origin as Prisma.InputJsonObject }),
        },
        select: SELECT,
      })
      await addWatchers(tx, issueId, [authorId, ...mentioned])
      await indexComments(tx, issueId)
      await insertNotifications(tx, issueId, authorId, notifications)
      const created = toView(row)
      if (event !== undefined) {
        await this.outbox.write(tx, event(created))
      }

      return created
    })
  }

  /** Remplace le corps et date la modification ; `null` quand le commentaire n'existe plus. */
  async update(
    issueId: string,
    id: string,
    body: Document,
    mentioned: readonly string[],
    actorId: string,
    notifications: NotificationPlan = EMPTY_PLAN,
  ): Promise<CommentView | null> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.issueComment.updateMany({
        where: { id, issueId },
        data: { body: body as Prisma.InputJsonObject, editedAt: new Date() },
      })
      if (changed.count === 0) {
        return null
      }
      await addWatchers(tx, issueId, mentioned)
      await indexComments(tx, issueId)
      await insertNotifications(tx, issueId, actorId, notifications)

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
