// -- Imports internes --
import { Prisma } from '../database/generated/client.js'

/**
 * Condition SQL : la liste `column` (restrictions `kind` de la page et de ses ancêtres) est vide, ou chaque page
 * qu'elle contient porte le compte, directement ou par un groupe.
 */
const listsCaller = (column: Prisma.Sql, kind: 'view' | 'edit', userId: string): Prisma.Sql =>
  Prisma.sql`(COALESCE(cardinality(${column}), 0) = 0 OR ${column} <@ ARRAY(
    SELECT r."page_id" FROM "page_restriction" r
    WHERE r."kind" = ${kind}::page_restriction_kind AND r."page_id" = ANY(${column})
      AND ((r."principal_type" = 'user' AND r."principal_id" = ${userId}::uuid)
        OR (r."principal_type" = 'group' AND r."principal_id" IN (
          SELECT m."group_id" FROM "group_member" m WHERE m."user_id" = ${userId}::uuid)))))`

/**
 * Condition SQL de lecture d'une page, pour l'alias `alias` : aucune restriction de lecture ne pèse sur elle, ou
 * chaque page de sa liste `view_restrictors` porte le compte (directement ou par un groupe). Une page cachée
 * entraîne ses descendants, qui héritent de la même liste.
 */
export const visibleTo = (alias: string, userId: string): Prisma.Sql =>
  listsCaller(Prisma.raw(`${alias}."view_restrictors"`), 'view', userId)

/**
 * Condition SQL d'écriture d'une page, pour l'alias `alias` : mêmes règles que `visibleTo` sur la liste
 * `edit_restrictors`. Une restriction d'édition qui ne liste pas le compte lui retire `page.delete` sur la page.
 */
export const editableBy = (alias: string, userId: string): Prisma.Sql =>
  listsCaller(Prisma.raw(`${alias}."edit_restrictors"`), 'edit', userId)

/** Où une personne lit des pages : les projets dont la base de connaissances se lit, et les espaces autonomes. */
export type ReadableScope = { projectIds: readonly string[]; spaceIds: readonly string[] }

/** Condition SQL : la page `alias` est dans un espace que la personne lit (le jeu de clés, avant les restrictions). */
export const inReadableSpace = (alias: string, scope: ReadableScope): Prisma.Sql =>
  Prisma.sql`${Prisma.raw(alias)}."space_id" IN (
    SELECT s."id" FROM "space" s
    WHERE s."project_id" = ANY(${[...scope.projectIds]}::uuid[]) OR s."id" = ANY(${[...scope.spaceIds]}::uuid[]))`

/**
 * Condition SQL de lecture complète d'une page vivante : espace lisible, page non archivée et restrictions de
 * lecture (de la page et de ses ancêtres) qui listent le compte. Évaluée à la requête, jamais copiée dans un index.
 */
export const readablePage = (alias: string, scope: ReadableScope, userId: string): Prisma.Sql =>
  Prisma.sql`(${inReadableSpace(alias, scope)} AND ${Prisma.raw(alias)}."archived_at" IS NULL AND ${visibleTo(alias, userId)})`

/** Verrou qui sérialise les écritures sur l'arbre d'un espace (déplacement, restriction, archivage). */
export const lockSpaceTree = async (
  tx: Prisma.TransactionClient,
  spaceId: string,
): Promise<void> => {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`page-tree:${spaceId}`}, 0))`
}

/**
 * Recalcule, d'une seule requête récursive, les listes et les racines de restriction de la page et de tout son
 * sous-arbre : la liste d'une page est celle de son parent, plus elle-même quand elle porte une restriction de
 * ce genre. À appeler dans la transaction qui change une restriction ou le parent d'une page.
 */
export const recomputeRestrictors = async (
  tx: Prisma.TransactionClient,
  rootId: string,
): Promise<void> => {
  await tx.$executeRaw`
    WITH RECURSIVE sub AS (
      SELECT p."id",
        COALESCE(par."view_restrictors", '{}'::uuid[]) || CASE WHEN EXISTS (
          SELECT 1 FROM "page_restriction" r WHERE r."page_id" = p."id" AND r."kind" = 'view')
          THEN ARRAY[p."id"] ELSE '{}'::uuid[] END AS v,
        COALESCE(par."edit_restrictors", '{}'::uuid[]) || CASE WHEN EXISTS (
          SELECT 1 FROM "page_restriction" r WHERE r."page_id" = p."id" AND r."kind" = 'edit')
          THEN ARRAY[p."id"] ELSE '{}'::uuid[] END AS e
      FROM "page" p LEFT JOIN "page" par ON par."id" = p."parent_id"
      WHERE p."id" = ${rootId}::uuid
      UNION ALL
      SELECT c."id",
        sub.v || CASE WHEN EXISTS (
          SELECT 1 FROM "page_restriction" r WHERE r."page_id" = c."id" AND r."kind" = 'view')
          THEN ARRAY[c."id"] ELSE '{}'::uuid[] END,
        sub.e || CASE WHEN EXISTS (
          SELECT 1 FROM "page_restriction" r WHERE r."page_id" = c."id" AND r."kind" = 'edit')
          THEN ARRAY[c."id"] ELSE '{}'::uuid[] END
      FROM "page" c JOIN sub ON c."parent_id" = sub."id"
    )
    UPDATE "page" SET
      "view_restrictors" = sub.v, "view_restriction_root_id" = sub.v[cardinality(sub.v)],
      "edit_restrictors" = sub.e, "edit_restriction_root_id" = sub.e[cardinality(sub.e)]
    FROM sub WHERE "page"."id" = sub."id"`
}

/**
 * Révoque les partages d'invité des pages du sous-arbre qu'une restriction de lecture couvre désormais, ou qui ont
 * quitté l'espace où elles ont été partagées ; renvoie les partages révoqués. À appeler après `recomputeRestrictors`,
 * dans la même transaction.
 */
export const revokeHiddenGuestShares = async (
  tx: Prisma.TransactionClient,
  rootId: string,
): Promise<string[]> => {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE sub AS (
      SELECT p."id" FROM "page" p WHERE p."id" = ${rootId}::uuid
      UNION ALL
      SELECT c."id" FROM "page" c JOIN sub ON c."parent_id" = sub."id"
    )
    UPDATE "guest_share" s SET "revoked_at" = now()
    FROM "page" p
    WHERE s."page_id" = p."id" AND p."id" IN (SELECT "id" FROM sub) AND s."revoked_at" IS NULL
      AND (cardinality(p."view_restrictors") > 0 OR p."space_id" IS DISTINCT FROM s."space_id")
    RETURNING s."id"`

  return rows.map((row) => row.id)
}

/** Vrai quand `candidate` est la page `pageId` ou l'un de ses descendants. */
export const isInSubtree = async (
  tx: Prisma.TransactionClient,
  pageId: string,
  candidate: string,
): Promise<boolean> => {
  const rows = await tx.$queryRaw<{ found: number }[]>`
    WITH RECURSIVE up AS (
      SELECT p."id", p."parent_id" FROM "page" p WHERE p."id" = ${candidate}::uuid
      UNION ALL
      SELECT p."id", p."parent_id" FROM "page" p JOIN up ON p."id" = up."parent_id"
    )
    SELECT 1 AS found FROM up WHERE up."id" = ${pageId}::uuid LIMIT 1`

  return rows.length > 0
}
