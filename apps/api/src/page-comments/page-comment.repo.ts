// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { PageCommentRecord, PageCommentView } from './page-comment.types.js'
import type { AuditCursor } from '../audit/audit.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'
import type { UserRefRow } from '../identity/user-ref.js'
import { insertPageNotifications } from '../notifications/page-notification.repo.js'
import type { PageRecipient } from '../notifications/page-notification.types.js'
import { indexPageComments } from '../search/search-index.repo.js'

const SELECT = {
  id: true,
  body: true,
  createdAt: true,
  editedAt: true,
  resolvedAt: true,
  author: { select: USER_REF_SELECT },
  resolvedBy: { select: USER_REF_SELECT },
} as const

type Row = {
  id: string
  body: unknown
  createdAt: Date
  editedAt: Date | null
  resolvedAt: Date | null
  author: UserRefRow | null
  resolvedBy: UserRefRow | null
}

const toView = (row: Row): PageCommentView => ({
  ...row,
  body: row.body as Document,
  author: toUserRefOrNull(row.author),
  resolvedBy: toUserRefOrNull(row.resolvedBy),
  resolved: row.resolvedAt !== null,
})

/** Commentaires d'une page ; l'index de recherche et les mentions suivent dans la même transaction. */
@Injectable()
export class PageCommentRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Du plus ancien au plus récent, à partir du curseur ; `limit` lignes au plus. */
  async list(
    pageId: string,
    after: AuditCursor | undefined,
    limit: number,
  ): Promise<PageCommentView[]> {
    const rows = await this.prisma.pageComment.findMany({
      where:
        after === undefined
          ? { pageId }
          : {
              pageId,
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

  async find(pageId: string, id: string): Promise<PageCommentRecord | null> {
    const row = await this.prisma.pageComment.findFirst({
      where: { id, pageId },
      select: { id: true, authorId: true, body: true, resolvedAt: true },
    })

    return row === null ? null : { ...row, body: row.body as Document }
  }

  async create(
    pageId: string,
    authorId: string,
    body: Document,
    notified: readonly PageRecipient[],
  ): Promise<PageCommentView> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.pageComment.create({
        data: { pageId, authorId, body: body as Prisma.InputJsonObject },
        select: SELECT,
      })
      await indexPageComments(tx, pageId)
      await insertPageNotifications(tx, pageId, authorId, notified)

      return toView(row)
    })
  }

  /** Remplace le corps et date la modification ; `null` quand le commentaire n'existe plus. */
  async update(
    pageId: string,
    id: string,
    body: Document,
    actorId: string,
    notified: readonly PageRecipient[],
  ): Promise<PageCommentView | null> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.pageComment.updateMany({
        where: { id, pageId },
        data: { body: body as Prisma.InputJsonObject, editedAt: new Date() },
      })
      if (changed.count === 0) {
        return null
      }
      await indexPageComments(tx, pageId)
      await insertPageNotifications(tx, pageId, actorId, notified)

      return toView(await tx.pageComment.findUniqueOrThrow({ where: { id }, select: SELECT }))
    })
  }

  /** `false` quand le commentaire n'existe plus. */
  async remove(pageId: string, id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.pageComment.deleteMany({ where: { id, pageId } })
      await indexPageComments(tx, pageId)

      return removed.count > 0
    })
  }

  /** Marque le commentaire résolu (par `resolverId`) ou le rouvre (`null`) ; `null` quand il n'existe plus. */
  async setResolved(
    pageId: string,
    id: string,
    resolverId: string | null,
  ): Promise<PageCommentView | null> {
    const changed = await this.prisma.pageComment.updateMany({
      where: { id, pageId },
      data:
        resolverId === null
          ? { resolvedAt: null, resolvedById: null }
          : { resolvedAt: new Date(), resolvedById: resolverId },
    })
    if (changed.count === 0) {
      return null
    }

    return toView(
      await this.prisma.pageComment.findUniqueOrThrow({ where: { id }, select: SELECT }),
    )
  }
}
