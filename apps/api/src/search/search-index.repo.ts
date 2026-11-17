// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { Prisma } from '../database/generated/client.js'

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
}
