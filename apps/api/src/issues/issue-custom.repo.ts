// -- Imports internes --
import { RejectedError } from './issue-structure.repo.js'
import type { Prisma } from '../database/generated/client.js'

/**
 * Vérifie, dans la transaction et sous le verrou du projet, que chaque champ dont une valeur s'écrit existe encore
 * et reste actif : une suppression ou un archivage survenu depuis la validation refuse l'écriture.
 */
export const assertFieldsActive = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  keys: readonly string[],
): Promise<void> => {
  if (keys.length === 0) {
    return
  }
  const live = await tx.customField.count({
    where: { projectId, archived: false, key: { in: [...keys] } },
  })
  if (live !== keys.length) {
    throw new RejectedError('unknown_field')
  }
}
