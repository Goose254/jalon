// -- Imports internes --
import { createCounter } from './project-counter.repo.js'
import { DEFAULT_STATUSES, DEFAULT_TYPES } from './workflow.defaults.js'
import type { Prisma } from '../database/generated/client.js'

/**
 * Prépare un projet neuf pour les tickets : compteur de numéros, types et statuts par défaut, et pour chaque statut
 * une transition depuis n'importe quel statut, ouverte à tous.
 */
export const seedProjectWorkflow = async (
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<void> => {
  await createCounter(tx, projectId)
  await tx.issueType.createMany({
    data: DEFAULT_TYPES.map((type, position) => ({ projectId, ...type, position })),
  })
  const statuses = await tx.issueStatus.createManyAndReturn({
    data: DEFAULT_STATUSES.map((status, position) => ({ projectId, ...status, position })),
    select: { id: true, name: true },
  })
  await tx.workflowTransition.createMany({
    data: statuses.map((status) => ({
      projectId,
      name: status.name,
      fromStatusId: null,
      toStatusId: status.id,
    })),
  })
}
