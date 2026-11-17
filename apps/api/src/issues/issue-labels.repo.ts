// -- Imports internes --
import type { Prisma } from '../database/generated/client.js'

/**
 * Remplace les étiquettes d'un ticket par `names`. Une étiquette inconnue du projet est créée à la première
 * utilisation ; l'unicité ignore la casse et la première graphie reste.
 */
export const replaceLabels = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  issueId: string,
  names: readonly string[],
): Promise<void> => {
  await tx.issueLabel.deleteMany({ where: { issueId } })
  if (names.length === 0) {
    return
  }
  await tx.label.createMany({
    data: names.map((name) => ({ projectId, name, nameKey: name.toLowerCase() })),
    skipDuplicates: true,
  })
  const labels = await tx.label.findMany({
    where: { projectId, nameKey: { in: names.map((name) => name.toLowerCase()) } },
    select: { id: true },
  })
  await tx.issueLabel.createMany({
    data: labels.map((label) => ({ issueId, labelId: label.id })),
  })
}
