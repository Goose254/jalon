// -- Imports bibliothèques --
import { emptyDocument } from '@jalon/editor'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { rankFor } from './page-rank.repo.js'
import { lockSpaceTree } from './page-sql.repo.js'
import type { NewPage, PagePlacement } from './page.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { indexPageTitle } from '../search/search-index.repo.js'

/** Résultat d'une création : la page, ou la raison pour laquelle le parent ou le repère ne convient pas. */
export type CreateResult = { kind: 'created'; id: string } | { kind: 'invalid' }

export type ArchiveResult =
  { kind: 'archived'; count: number } | { kind: 'not_found' } | { kind: 'has_children' }

export type RestoreResult =
  | { kind: 'restored'; count: number }
  | { kind: 'not_found' }
  | { kind: 'not_archived' }
  | { kind: 'parent_archived' }

/** Écritures sur les pages qui ne touchent ni leur place dans l'arbre ni leurs restrictions. */
@Injectable()
export class PageWriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée la page, vide, parmi les sœurs de son parent ; elle hérite des restrictions de son parent. */
  create(spaceId: string, input: NewPage, placement: PagePlacement): Promise<CreateResult> {
    return this.prisma.$transaction(async (tx): Promise<CreateResult> => {
      await lockSpaceTree(tx, spaceId)
      const parent =
        input.parentId === null
          ? null
          : await tx.page.findUnique({
              where: { id: input.parentId },
              select: {
                spaceId: true,
                archivedAt: true,
                viewRestrictors: true,
                editRestrictors: true,
              },
            })
      if (
        input.parentId !== null &&
        (parent === null || parent.spaceId !== spaceId || parent.archivedAt !== null)
      ) {
        return { kind: 'invalid' }
      }
      const rank = await rankFor(tx, spaceId, input.parentId, null, placement)
      if (rank === null) {
        return { kind: 'invalid' }
      }
      const view = parent?.viewRestrictors ?? []
      const edit = parent?.editRestrictors ?? []
      const page = await tx.page.create({
        data: {
          spaceId,
          parentId: input.parentId,
          rank,
          title: input.title,
          contentJson: emptyDocument() as unknown as Prisma.InputJsonValue,
          authorId: input.authorId,
          lastEditorId: input.authorId,
          viewRestrictors: view,
          viewRestrictionRootId: view.at(-1) ?? null,
          editRestrictors: edit,
          editRestrictionRootId: edit.at(-1) ?? null,
        },
        select: { id: true },
      })
      await indexPageTitle(tx, page.id, input.title)

      return { kind: 'created', id: page.id }
    })
  }

  /** Change le titre ; renvoie `false` quand la page n'existe plus ou est archivée. */
  async rename(id: string, title: string, editorId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.page.updateMany({
        where: { id, archivedAt: null },
        data: { title, lastEditorId: editorId },
      })
      if (result.count > 0) {
        await indexPageTitle(tx, id, title)
      }

      return result.count > 0
    })
  }

  /**
   * Archive la page et tout ce qui est encore vivant dans son sous-arbre, au même instant. Sans `withChildren`,
   * une page qui a des sous-pages vivantes est refusée.
   */
  archive(id: string, withChildren: boolean): Promise<ArchiveResult> {
    return this.prisma.$transaction(async (tx): Promise<ArchiveResult> => {
      const page = await tx.page.findUnique({
        where: { id },
        select: { spaceId: true, archivedAt: true },
      })
      if (page === null || page.archivedAt !== null) {
        return { kind: 'not_found' }
      }
      await lockSpaceTree(tx, page.spaceId)
      if (!withChildren) {
        const alive = await tx.page.count({ where: { parentId: id, archivedAt: null } })
        if (alive > 0) {
          return { kind: 'has_children' }
        }
      }
      const count = await tx.$executeRaw`
        WITH RECURSIVE sub AS (
          SELECT p."id" FROM "page" p WHERE p."id" = ${id}::uuid AND p."archived_at" IS NULL
          UNION ALL
          SELECT c."id" FROM "page" c JOIN sub ON c."parent_id" = sub."id" WHERE c."archived_at" IS NULL
        )
        UPDATE "page" SET "archived_at" = CURRENT_TIMESTAMP WHERE "id" IN (SELECT "id" FROM sub)`

      return { kind: 'archived', count }
    })
  }

  /** Restaure la page et ce qui a été archivé avec elle ; un parent archivé garde ses sous-pages archivées. */
  restore(id: string): Promise<RestoreResult> {
    return this.prisma.$transaction(async (tx): Promise<RestoreResult> => {
      const page = await tx.page.findUnique({
        where: { id },
        select: { spaceId: true, archivedAt: true, parent: { select: { archivedAt: true } } },
      })
      if (page === null) {
        return { kind: 'not_found' }
      }
      await lockSpaceTree(tx, page.spaceId)
      if (page.archivedAt === null) {
        return { kind: 'not_archived' }
      }
      if (page.parent?.archivedAt != null) {
        return { kind: 'parent_archived' }
      }
      const count = await tx.$executeRaw`
        WITH RECURSIVE sub AS (
          SELECT p."id", p."archived_at" AS stamp FROM "page" p WHERE p."id" = ${id}::uuid
          UNION ALL
          SELECT c."id", sub.stamp FROM "page" c JOIN sub ON c."parent_id" = sub."id"
          WHERE c."archived_at" = sub.stamp
        )
        UPDATE "page" SET "archived_at" = NULL WHERE "id" IN (SELECT "id" FROM sub)`

      return { kind: 'restored', count }
    })
  }

  /**
   * Supprime pour de bon les pages archivées avant `cutoff`, sous-arbres compris. Rend le nombre de lignes et les clés
   * des fichiers de leurs pièces jointes, que l'appelant efface du stockage.
   */
  async purgeArchivedBefore(cutoff: Date): Promise<{ count: number; storageKeys: string[] }> {
    const files = await this.prisma.pageAttachment.findMany({
      where: { page: { archivedAt: { lt: cutoff } } },
      select: { storageKey: true },
    })
    const result = await this.prisma.page.deleteMany({ where: { archivedAt: { lt: cutoff } } })

    return { count: result.count, storageKeys: files.map((file) => file.storageKey) }
  }
}
