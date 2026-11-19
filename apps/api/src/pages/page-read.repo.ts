// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { visibleTo } from './page-sql.repo.js'
import type { ArchivedPage, PageChild, PageNode, PageRow, PageTree } from './page.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT } from '../identity/user-ref.js'

/** Au plus ce nombre de pages dans l'arbre d'un espace. */
export const TREE_LIMIT = 2000

/** Profondeur maximale parcourue : une borne contre un arbre dégénéré. */
const MAX_DEPTH = 64

const ROW_SELECTION = {
  id: true,
  spaceId: true,
  parentId: true,
  title: true,
  rank: true,
  contentJson: true,
  contentFlagged: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  viewRestrictors: true,
  editRestrictors: true,
  author: { select: USER_REF_SELECT },
  lastEditor: { select: USER_REF_SELECT },
} as const

type NodeRecord = {
  id: string
  parentId: string | null
  title: string
  rank: string
  viewRestricted: boolean
  editRestricted: boolean
}

const toNode = ({
  id,
  parentId,
  title,
  rank,
  viewRestricted,
  editRestricted,
}: NodeRecord): PageNode => ({
  id,
  parentId,
  title,
  rank,
  viewRestricted,
  editRestricted,
})

/** Lectures de l'arbre des pages ; chaque liste applique elle-même la condition de lecture de l'appelant. */
@Injectable()
export class PageReadRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Une page par identifiant, archivée ou non ; l'appelant a déjà établi que le compte la lit. */
  async findRow(id: string): Promise<PageRow | null> {
    const page = await this.prisma.page.findUnique({ where: { id }, select: ROW_SELECTION })
    if (page === null) {
      return null
    }
    const { contentJson, viewRestrictors, editRestrictors, ...rest } = page

    return {
      ...rest,
      content: contentJson,
      viewRestricted: viewRestrictors.length > 0,
      editRestricted: editRestrictors.length > 0,
    }
  }

  /** Vrai quand l'espace est archivé (ou n'existe pas). */
  async spaceArchived(spaceId: string): Promise<boolean> {
    const space = await this.prisma.space.findUnique({
      where: { id: spaceId },
      select: { archivedAt: true },
    })

    return space === null || space.archivedAt !== null
  }

  /** La clé de l'espace. */
  async spaceKeyOf(spaceId: string): Promise<string | null> {
    const space = await this.prisma.space.findUnique({
      where: { id: spaceId },
      select: { key: true },
    })

    return space?.key ?? null
  }

  /** Les ancêtres de la page, du plus haut au parent. */
  async ancestors(id: string): Promise<{ id: string; title: string }[]> {
    return this.prisma.$queryRaw<{ id: string; title: string }[]>`
      WITH RECURSIVE up AS (
        SELECT p."id", p."title", p."parent_id", 0 AS depth FROM "page" p
        WHERE p."id" = (SELECT "parent_id" FROM "page" WHERE "id" = ${id}::uuid)
        UNION ALL
        SELECT p."id", p."title", p."parent_id", up.depth + 1 FROM "page" p JOIN up ON p."id" = up."parent_id"
      )
      SELECT up."id", up."title" FROM up ORDER BY up.depth DESC`
  }

  /**
   * Les pages visibles et non archivées de l'espace, des racines vers les feuilles (profondeur, rang) : en une
   * requête récursive qui s'arrête aux pages cachées, donc à leurs descendants. Une page de plus que la borne
   * est lue pour savoir si l'arbre est tronqué.
   */
  async tree(spaceId: string, userId: string): Promise<PageTree> {
    const rows = await this.prisma.$queryRaw<NodeRecord[]>`
      WITH RECURSIVE tree AS (
        SELECT p."id", p."parent_id", p."title", p."rank", p."view_restrictors", p."edit_restrictors", 0 AS depth
        FROM "page" p
        WHERE p."space_id" = ${spaceId}::uuid AND p."parent_id" IS NULL AND p."archived_at" IS NULL
          AND ${visibleTo('p', userId)}
        UNION ALL
        SELECT c."id", c."parent_id", c."title", c."rank", c."view_restrictors", c."edit_restrictors", tree.depth + 1
        FROM "page" c JOIN tree ON c."parent_id" = tree."id"
        WHERE c."archived_at" IS NULL AND tree.depth < ${MAX_DEPTH} AND ${visibleTo('c', userId)}
      )
      SELECT tree."id", tree."parent_id" AS "parentId", tree."title", tree."rank",
        COALESCE(cardinality(tree."view_restrictors"), 0) > 0 AS "viewRestricted",
        COALESCE(cardinality(tree."edit_restrictors"), 0) > 0 AS "editRestricted"
      FROM tree ORDER BY tree.depth, tree."rank", tree."id" LIMIT ${TREE_LIMIT + 1}`

    return { pages: rows.slice(0, TREE_LIMIT).map(toNode), truncated: rows.length > TREE_LIMIT }
  }

  /** Les enfants visibles et non archivés d'une page, ou les racines de l'espace quand `parentId` est nul. */
  async children(spaceId: string, parentId: string | null, userId: string): Promise<PageChild[]> {
    const parent =
      parentId === null
        ? Prisma.sql`c."parent_id" IS NULL`
        : Prisma.sql`c."parent_id" = ${parentId}::uuid`
    const rows = await this.prisma.$queryRaw<(NodeRecord & { hasChildren: boolean })[]>`
      SELECT c."id", c."parent_id" AS "parentId", c."title", c."rank",
        COALESCE(cardinality(c."view_restrictors"), 0) > 0 AS "viewRestricted",
        COALESCE(cardinality(c."edit_restrictors"), 0) > 0 AS "editRestricted",
        EXISTS (SELECT 1 FROM "page" k WHERE k."parent_id" = c."id" AND k."archived_at" IS NULL
          AND ${visibleTo('k', userId)}) AS "hasChildren"
      FROM "page" c
      WHERE c."space_id" = ${spaceId}::uuid AND ${parent} AND c."archived_at" IS NULL AND ${visibleTo('c', userId)}
      ORDER BY c."rank", c."id"`

    return rows.map((row) => ({ ...toNode(row), hasChildren: row.hasChildren }))
  }

  /** Les pages archivées visibles qui n'ont pas été archivées avec leur parent. */
  async archivedRoots(spaceId: string, userId: string): Promise<ArchivedPage[]> {
    return this.prisma.$queryRaw<ArchivedPage[]>`
      SELECT p."id", p."title", p."parent_id" AS "parentId", p."archived_at" AS "archivedAt"
      FROM "page" p LEFT JOIN "page" par ON par."id" = p."parent_id"
      WHERE p."space_id" = ${spaceId}::uuid AND p."archived_at" IS NOT NULL
        AND (par."id" IS NULL OR par."archived_at" IS DISTINCT FROM p."archived_at")
        AND ${visibleTo('p', userId)}
      ORDER BY p."archived_at" DESC, p."id"`
  }
}
