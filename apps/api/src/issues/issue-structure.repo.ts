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

/**
 * Vérifie, sous le verrou du projet, que le ticket `selfId` (`null` en création) peut aller dans le sprint `sprintId`
 * ou en sortir (`null`) : les sprints sont activés, le sprint du projet n'est pas clos, et le ticket n'est pas dans un
 * sprint clos, que rien ne modifie plus.
 */
export const assertSprint = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  selfId: string | null,
  sprintId: string | null,
): Promise<{ id: string; name: string } | null> => {
  if (selfId !== null) {
    const current = await tx.issue.findFirst({
      where: { id: selfId, projectId },
      select: { sprint: { select: { state: true } } },
    })
    if (current?.sprint?.state === 'closed') {
      throw new RejectedError('sprint_closed')
    }
  }
  if (sprintId === null) {
    return null
  }
  const sprint = await tx.sprint.findFirst({
    where: { id: sprintId, projectId },
    select: { id: true, name: true, state: true, project: { select: { sprintsEnabled: true } } },
  })
  if (sprint === null) {
    throw new RejectedError('unknown_sprint')
  }
  if (!sprint.project.sprintsEnabled) {
    throw new RejectedError('sprints_disabled')
  }
  if (sprint.state === 'closed') {
    throw new RejectedError('sprint_closed')
  }

  return { id: sprint.id, name: sprint.name }
}

/** Vérifie que `versionId` est une version du projet qui peut encore recevoir des tickets. */
export const assertFixVersion = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  versionId: string,
): Promise<{ id: string; name: string }> => {
  const version = await tx.version.findFirst({
    where: { id: versionId, projectId },
    select: { id: true, name: true, state: true },
  })
  if (version === null) {
    throw new RejectedError('unknown_version')
  }
  if (version.state === 'archived') {
    throw new RejectedError('version_archived')
  }

  return { id: version.id, name: version.name }
}

/** Un epic ne reste pas dans un sprint : à appeler une fois le type et le sprint du ticket écrits. */
export const assertNotEpicInSprint = async (
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> => {
  if (
    (await tx.issue.count({ where: { id, sprintId: { not: null }, type: { isEpic: true } } })) > 0
  ) {
    throw new RejectedError('epic_in_sprint')
  }
}
