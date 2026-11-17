// -- Imports internes --
import type { Prisma } from '../database/generated/client.js'

/** Crée la base de connaissances d'un projet : l'espace qui porte la clé du projet et s'archive avec lui. */
export const createKnowledgeBase = async (
  tx: Prisma.TransactionClient,
  project: { id: string; key: string; name: string; archivedAt: Date | null },
): Promise<void> => {
  await tx.space.create({
    data: {
      key: project.key,
      name: project.name,
      projectId: project.id,
      archivedAt: project.archivedAt,
    },
  })
}
