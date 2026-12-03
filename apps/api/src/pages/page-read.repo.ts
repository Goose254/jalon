// -- Imports bibliothèques --
import { isPageIcon, isPageIconColor } from '@jalon/shared'
import type { PageIcon, PageIconColor, PageKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { visibleTo } from './page-sql.repo.js'
import type {
  ArchivedPage,
  ListingItem,
  ListingOrder,
  PageAncestor,
  PageChild,
  PageNode,
  PageRow,
  PageTree,
} from './page.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, avatarOf, toUserRefOrNull } from '../identity/user-ref.js'

/** Au plus ce nombre de pages dans l'arbre d'un espace. */
export const TREE_LIMIT = 2000

/** Profondeur maximale parcourue : une borne contre un arbre dégénéré. */
const MAX_DEPTH = 64

const ROW_SELECTION = {
  id: true,
  spaceId: true,
  parentId: true,
  title: true,
  kind: true,
  icon: true,
  iconColor: true,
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
  kind: PageKind
  icon: string | null
  iconColor: string | null
  rank: string
  viewRestricted: boolean
  editRestricted: boolean
}

/** Une icône ou une couleur inconnue du catalogue (écrite par une version plus récente) se lit comme absente. */
export const knownIcon = (icon: string | null): PageIcon | null => (isPageIcon(icon) ? icon : null)

export const knownIconColor = (color: string | null): PageIconColor | null =>
  isPageIconColor(color) ? color : null

const toNode = ({
  id,
  parentId,
  title,
  kind,
  icon,
  iconColor,
  rank,
  viewRestricted,
  editRestricted,
}: NodeRecord): PageNode => ({
  id,
  parentId,
  title,
  kind,
  icon: knownIcon(icon),
  iconColor: knownIconColor(iconColor),
  rank,
  viewRestricted,
  editRestricted,
})

/** La clause de tri d'une liste de dossier : colonnes choisies dans une liste fermée, l'identifiant départage. */
const listingOrderBy = ({ sort, direction }: ListingOrder): Prisma.Sql => {
  const way = Prisma.raw(direction === 'desc' ? 'DESC' : 'ASC')
  switch (sort) {
    case 'title':
      return Prisma.sql`lower(c."title") ${way}, c."title" ${way}, c."id"`
    case 'updated':
      return Prisma.sql`c."updated_at" ${way}, c."id"`
    default:
      return Prisma.sql`c."rank" ${way}, c."id"`
  }
}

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
    const { contentJson, viewRestrictors, editRestrictors, icon, iconColor, ...rest } = page

    return {
      ...rest,
      author: toUserRefOrNull(rest.author),
      lastEditor: toUserRefOrNull(rest.lastEditor),
      icon: knownIcon(icon),
      iconColor: knownIconColor(iconColor),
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

  /** Le projet dont l'espace est la base de connaissances ; nul pour un espace autonome. */
  async projectIdOf(spaceId: string): Promise<string | null> {
    const space = await this.prisma.space.findUnique({
      where: { id: spaceId },
      select: { projectId: true },
    })

    return space?.projectId ?? null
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
  async ancestors(id: string): Promise<PageAncestor[]> {
    const rows = await this.prisma.$queryRaw<
      { id: string; title: string; kind: PageKind; icon: string | null; iconColor: string | null }[]
    >`
      WITH RECURSIVE up AS (
        SELECT p."id", p."title", p."kind", p."icon", p."icon_color", p."parent_id", 0 AS depth FROM "page" p
        WHERE p."id" = (SELECT "parent_id" FROM "page" WHERE "id" = ${id}::uuid)
        UNION ALL
        SELECT p."id", p."title", p."kind", p."icon", p."icon_color", p."parent_id", up.depth + 1
        FROM "page" p JOIN up ON p."id" = up."parent_id"
      )
      SELECT up."id", up."title", up."kind", up."icon", up."icon_color" AS "iconColor"
      FROM up ORDER BY up.depth DESC`

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      icon: knownIcon(row.icon),
      iconColor: knownIconColor(row.iconColor),
    }))
  }

  /**
   * Les pages visibles et non archivées de l'espace, des racines vers les feuilles (profondeur, rang) : en une
   * requête récursive qui s'arrête aux pages cachées, donc à leurs descendants. Une page de plus que la borne
   * est lue pour savoir si l'arbre est tronqué.
   */
  async tree(spaceId: string, userId: string): Promise<PageTree> {
    const rows = await this.prisma.$queryRaw<NodeRecord[]>`
      WITH RECURSIVE tree AS (
        SELECT p."id", p."parent_id", p."title", p."kind", p."icon", p."icon_color", p."rank",
          p."view_restrictors", p."edit_restrictors", 0 AS depth
        FROM "page" p
        WHERE p."space_id" = ${spaceId}::uuid AND p."parent_id" IS NULL AND p."archived_at" IS NULL
          AND ${visibleTo('p', userId)}
        UNION ALL
        SELECT c."id", c."parent_id", c."title", c."kind", c."icon", c."icon_color", c."rank",
          c."view_restrictors", c."edit_restrictors", tree.depth + 1
        FROM "page" c JOIN tree ON c."parent_id" = tree."id"
        WHERE c."archived_at" IS NULL AND tree.depth < ${MAX_DEPTH} AND ${visibleTo('c', userId)}
      )
      SELECT tree."id", tree."parent_id" AS "parentId", tree."title", tree."kind", tree."icon",
        tree."icon_color" AS "iconColor", tree."rank",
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
      SELECT c."id", c."parent_id" AS "parentId", c."title", c."kind", c."icon",
        c."icon_color" AS "iconColor", c."rank",
        COALESCE(cardinality(c."view_restrictors"), 0) > 0 AS "viewRestricted",
        COALESCE(cardinality(c."edit_restrictors"), 0) > 0 AS "editRestricted",
        EXISTS (SELECT 1 FROM "page" k WHERE k."parent_id" = c."id" AND k."archived_at" IS NULL
          AND ${visibleTo('k', userId)}) AS "hasChildren"
      FROM "page" c
      WHERE c."space_id" = ${spaceId}::uuid AND ${parent} AND c."archived_at" IS NULL AND ${visibleTo('c', userId)}
      ORDER BY c."rank", c."id"`

    return rows.map((row) => ({ ...toNode(row), hasChildren: row.hasChildren }))
  }

  /**
   * Le contenu d'un dossier (ou la racine de l'espace) pour son affichage en liste : les enfants visibles et non
   * archivés, avec leur dernière modification, au plus `limit`. Le filtre de lecture est celui de la requête ; une page
   * de plus est lue pour dire si la liste est tronquée.
   */
  async listing(
    spaceId: string,
    parentId: string | null,
    userId: string,
    limit: number,
    order: ListingOrder = { sort: 'manual', direction: 'asc' },
  ): Promise<{ items: ListingItem[]; truncated: boolean }> {
    const parent =
      parentId === null
        ? Prisma.sql`c."parent_id" IS NULL`
        : Prisma.sql`c."parent_id" = ${parentId}::uuid`
    const rows = await this.prisma.$queryRaw<
      (NodeRecord & {
        hasChildren: boolean
        updatedAt: Date
        editorId: string | null
        editorName: string | null
        editorKind: 'person' | 'service_account' | null
        editorAvatarKind: string | null
        editorAvatarColor: string | null
        editorAvatarPreset: string | null
        editorAvatarVersion: number | null
      })[]
    >`
      SELECT c."id", c."parent_id" AS "parentId", c."title", c."kind", c."icon",
        c."icon_color" AS "iconColor", c."rank", c."updated_at" AS "updatedAt",
        COALESCE(cardinality(c."view_restrictors"), 0) > 0 AS "viewRestricted",
        COALESCE(cardinality(c."edit_restrictors"), 0) > 0 AS "editRestricted",
        EXISTS (SELECT 1 FROM "page" k WHERE k."parent_id" = c."id" AND k."archived_at" IS NULL
          AND ${visibleTo('k', userId)}) AS "hasChildren",
        u."id" AS "editorId", u."display_name" AS "editorName", u."kind" AS "editorKind",
        u."avatar_kind"::text AS "editorAvatarKind", u."avatar_color" AS "editorAvatarColor",
        u."avatar_preset" AS "editorAvatarPreset", u."avatar_version" AS "editorAvatarVersion"
      FROM "page" c LEFT JOIN "user" u ON u."id" = c."last_editor_id"
      WHERE c."space_id" = ${spaceId}::uuid AND ${parent} AND c."archived_at" IS NULL AND ${visibleTo('c', userId)}
      ORDER BY ${listingOrderBy(order)} LIMIT ${limit + 1}`

    return {
      items: rows.slice(0, limit).map((row) => ({
        ...toNode(row),
        hasChildren: row.hasChildren,
        updatedAt: row.updatedAt,
        lastEditor:
          row.editorId === null
            ? null
            : {
                id: row.editorId,
                displayName: row.editorName ?? '',
                kind: row.editorKind ?? 'person',
                avatar:
                  row.editorKind === 'service_account'
                    ? { kind: 'initials' }
                    : avatarOf({
                        avatarKind: row.editorAvatarKind ?? 'initials',
                        avatarColor: row.editorAvatarColor,
                        avatarPreset: row.editorAvatarPreset,
                        avatarVersion: row.editorAvatarVersion ?? 0,
                      }),
              },
      })),
      truncated: rows.length > limit,
    }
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
