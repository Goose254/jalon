// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { Prisma } from '../database/generated/client.js'
import { syncIssueReferences } from '../references/reference-index.repo.js'

/** Longueur maximale du texte indexé d'un champ : le vecteur de recherche reste bien en deçà de sa limite de taille. */
export const SEARCH_TEXT_MAX = 100_000

const plain = (document: unknown): string =>
  document === null || document === undefined ? '' : toPlainText(document as Document)

/**
 * Le texte recherchable d'un ticket est tenu à jour dans la transaction de chaque écriture du titre, de la
 * description ou d'un commentaire ; la base recalcule le vecteur (déclencheur `issue_search_refresh`).
 */
export const indexTitle = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  issueId: string,
  title: string,
): Promise<void> => {
  await tx.$executeRaw`
    INSERT INTO "issue_search" ("issue_id", "project_id", "title")
    VALUES (${issueId}::uuid, ${projectId}::uuid, ${title})
    ON CONFLICT ("issue_id") DO UPDATE SET "title" = EXCLUDED."title"`
}

export const indexDescription = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  issueId: string,
  title: string,
  description: unknown,
): Promise<void> => {
  const text = plain(description).slice(0, SEARCH_TEXT_MAX)
  await tx.$executeRaw`
    INSERT INTO "issue_search" ("issue_id", "project_id", "title", "description")
    VALUES (${issueId}::uuid, ${projectId}::uuid, ${title}, ${text})
    ON CONFLICT ("issue_id") DO UPDATE SET "description" = EXCLUDED."description"`
  await syncIssueReferences(tx, issueId)
}

/** Recompose le texte des commentaires du ticket depuis les commentaires qui existent. */
export const indexComments = async (
  tx: Prisma.TransactionClient,
  issueId: string,
): Promise<void> => {
  const rows = await tx.issueComment.findMany({
    where: { issueId },
    select: { body: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  })
  const text = rows
    .map((row) => plain(row.body))
    .filter((line) => line !== '')
    .join('\n')
    .slice(0, SEARCH_TEXT_MAX)
  await tx.$executeRaw`UPDATE "issue_search" SET "comments" = ${text} WHERE "issue_id" = ${issueId}::uuid`
  await syncIssueReferences(tx, issueId)
}

/** Le titre d'une page dans l'index ; la ligne est créée au besoin. */
export const indexPageTitle = async (
  tx: Prisma.TransactionClient,
  pageId: string,
  title: string,
): Promise<void> => {
  await tx.$executeRaw`
    INSERT INTO "page_search" ("page_id", "title") VALUES (${pageId}::uuid, ${title})
    ON CONFLICT ("page_id") DO UPDATE SET "title" = EXCLUDED."title"`
}

/** Le texte brut d'une page dans l'index ; la ligne est créée au besoin, avec le titre courant de la page. */
export const indexPageBody = async (
  tx: Prisma.TransactionClient,
  pageId: string,
  text: string,
): Promise<void> => {
  await tx.$executeRaw`
    INSERT INTO "page_search" ("page_id", "title", "body")
    SELECT p."id", p."title", ${text.slice(0, SEARCH_TEXT_MAX)} FROM "page" p WHERE p."id" = ${pageId}::uuid
    ON CONFLICT ("page_id") DO UPDATE SET "body" = EXCLUDED."body"`
}

/** Recompose le texte des commentaires de la page depuis les commentaires qui existent. */
export const indexPageComments = async (
  tx: Prisma.TransactionClient,
  pageId: string,
): Promise<void> => {
  const rows = await tx.pageComment.findMany({
    where: { pageId },
    select: { body: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  })
  const text = rows
    .map((row) => plain(row.body))
    .filter((line) => line !== '')
    .join('\n')
    .slice(0, SEARCH_TEXT_MAX)
  await tx.$executeRaw`
    INSERT INTO "page_search" ("page_id", "title", "comments")
    SELECT p."id", p."title", ${text} FROM "page" p WHERE p."id" = ${pageId}::uuid
    ON CONFLICT ("page_id") DO UPDATE SET "comments" = EXCLUDED."comments"`
}
