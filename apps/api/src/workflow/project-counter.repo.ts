// -- Imports internes --
import type { Prisma } from '../database/generated/client.js'

/** Crée le compteur de numéros d'un projet, à zéro. */
export const createCounter = async (
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<void> => {
  await tx.projectIssueCounter.create({ data: { projectId } })
}

/**
 * Verrouille le projet pour la transaction : les écritures qui doivent voir un état stable de ses tickets et de
 * son workflow (création de ticket, changement de parent, suppression d'un statut) passent toutes par ce verrou, dans
 * cet ordre, avant de toucher une autre ligne.
 */
export const lockProject = async (
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<void> => {
  await tx.$queryRaw`SELECT 1 FROM "project_issue_counter" WHERE "project_id" = ${projectId}::uuid FOR UPDATE`
}

/** Attribue le numéro suivant du projet ; le verrou de la ligne tient jusqu'à la fin de la transaction. */
export const nextIssueNumber = async (
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<number> => {
  const counter = await tx.projectIssueCounter.update({
    where: { projectId },
    data: { lastNumber: { increment: 1 } },
    select: { lastNumber: true },
  })

  return counter.lastNumber
}
