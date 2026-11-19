// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { PageNotificationView } from './page-notification.types.js'
import type { AuditCursor } from '../audit/audit.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import type { UserRef } from '../identity/user-ref.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'

/** Écrit les mentions d'un commentaire de page dans la transaction qui le porte. */
export const insertPageNotifications = async (
  tx: Prisma.TransactionClient,
  pageId: string,
  actorId: string | null,
  recipientIds: readonly string[],
): Promise<void> => {
  if (recipientIds.length > 0) {
    await tx.pageNotification.createMany({
      data: recipientIds.map((recipientId) => ({ recipientId, pageId, actorId })),
    })
  }
}

type Row = {
  id: string
  created_at: Date
  read_at: Date | null
  page_id: string
  title: string
  space_id: string
  space_key: string
  actor_id: string | null
  actor_name: string | null
  actor_kind: UserRef['kind'] | null
}

/** Mentions de page d'un compte ; chaque lecture applique la lisibilité de la page à l'instant de la requête. */
@Injectable()
export class PageNotificationRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Du plus récent au plus ancien, bornée aux pages que le compte lit ; `limit` lignes au plus. */
  async list(
    userId: string,
    scope: ReadableScope,
    options: { unread: boolean; after: AuditCursor | undefined; limit: number },
  ): Promise<{ createdAt: Date; view: PageNotificationView }[]> {
    const unread = options.unread ? Prisma.sql`AND n."read_at" IS NULL` : Prisma.empty
    const after =
      options.after === undefined
        ? Prisma.empty
        : Prisma.sql`AND (n."created_at", n."id") < (${options.after.createdAt}, ${options.after.id}::uuid)`
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT n."id", n."created_at", n."read_at", p."id" AS page_id, p."title", s."id" AS space_id,
        s."key" AS space_key, u."id" AS actor_id, u."display_name" AS actor_name, u."kind"::text AS actor_kind
      FROM "page_notification" n
      JOIN "page" p ON p."id" = n."page_id"
      JOIN "space" s ON s."id" = p."space_id"
      LEFT JOIN "user" u ON u."id" = n."actor_id"
      WHERE n."recipient_id" = ${userId}::uuid AND ${readablePage('p', scope, userId)} ${unread} ${after}
      ORDER BY n."created_at" DESC, n."id" DESC
      LIMIT ${options.limit}`

    return rows.map((row) => ({
      createdAt: row.created_at,
      view: {
        id: row.id,
        kind: 'mentioned',
        page: { id: row.page_id, title: row.title, spaceId: row.space_id, spaceKey: row.space_key },
        actor:
          row.actor_id === null
            ? null
            : {
                id: row.actor_id,
                displayName: row.actor_name ?? '',
                kind: row.actor_kind ?? 'person',
              },
        createdAt: row.created_at,
        read: row.read_at !== null,
      },
    }))
  }

  async countUnread(userId: string, scope: ReadableScope): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count FROM "page_notification" n JOIN "page" p ON p."id" = n."page_id"
      WHERE n."recipient_id" = ${userId}::uuid AND n."read_at" IS NULL AND ${readablePage('p', scope, userId)}`

    return Number(rows[0]?.count ?? 0)
  }

  /** `false` quand la notification n'est pas celle du compte ; lire deux fois est sans effet. */
  async markRead(userId: string, id: string): Promise<boolean> {
    const owned = await this.prisma.pageNotification.updateMany({
      where: { id, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    })
    if (owned.count > 0) {
      return true
    }

    return (await this.prisma.pageNotification.count({ where: { id, recipientId: userId } })) > 0
  }

  async markAllRead(userId: string): Promise<number> {
    const result = await this.prisma.pageNotification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    })

    return result.count
  }
}
