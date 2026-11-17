// -- Imports internes --
import type { WriteRejection } from './issue.types.js'
import type { Prisma } from '../database/generated/client.js'

/** Refus interne qui défait la transaction : la structure du ticket violerait une règle. */
export class RejectedError extends Error {
  constructor(readonly reason: WriteRejection) {
    super(reason)
  }
}

/**
 * Vérifie, dans la transaction et sous le verrou du projet, que `parentId` peut être le parent du ticket `selfId`
 * (`null` pour un ticket en création) : un ticket du projet, de type epic, qui n'a pas lui-même de parent, et
 * le ticket n'a pas d'enfant. Un seul niveau rend les cycles impossibles.
 */
export const assertParent = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  selfId: string | null,
  parentId: string,
): Promise<void> => {
  const parent = await tx.issue.findFirst({
    where: { id: parentId, projectId },
    select: { id: true, parentId: true, type: { select: { isEpic: true } } },
  })
  if (parent === null) {
    throw new RejectedError('unknown_parent')
  }
  if (parent.id === selfId || !parent.type.isEpic || parent.parentId !== null) {
    throw new RejectedError('invalid_parent')
  }
  if (selfId !== null && (await tx.issue.count({ where: { parentId: selfId } })) > 0) {
    throw new RejectedError('invalid_parent')
  }
}

/** Vérifie que `typeId` est un type du projet et qu'un ticket qui a des enfants reste de type epic. */
export const assertType = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  selfId: string | null,
  typeId: string,
): Promise<{ id: string; name: string }> => {
  const type = await tx.issueType.findFirst({
    where: { id: typeId, projectId },
    select: { id: true, name: true, isEpic: true },
  })
  if (type === null) {
    throw new RejectedError('unknown_type')
  }
  if (
    selfId !== null &&
    !type.isEpic &&
    (await tx.issue.count({ where: { parentId: selfId } })) > 0
  ) {
    throw new RejectedError('epic_has_children')
  }

  return { id: type.id, name: type.name }
}
