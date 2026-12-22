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
 * Vérifie, dans la transaction et sous le verrou du projet, que la structure du ticket `id` est valide une fois ses
 * écritures faites : un ticket ordinaire a pour parent un epic du projet qui n'a pas lui-même de parent ; une
 * sous-tâche a un parent du projet qui n'est ni un epic ni une sous-tâche, et n'a pas d'enfant ; un epic a pour enfants
 * des tickets ordinaires, jamais des sous-tâches ; un ticket ordinaire non epic n'a que des sous-tâches pour enfants.
 */
export const assertShape = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  id: string,
): Promise<void> => {
  const issue = await tx.issue.findFirstOrThrow({
    where: { id, projectId },
    select: {
      parentId: true,
      type: { select: { isEpic: true, isSubtask: true } },
      children: { select: { type: { select: { isSubtask: true } } } },
    },
  })
  const { isEpic, isSubtask } = issue.type
  const subtasks = issue.children.filter((child) => child.type.isSubtask).length
  const plain = issue.children.length - subtasks
  if (issue.parentId === null) {
    if (isSubtask) {
      throw new RejectedError('subtask_needs_parent')
    }
  } else {
    const parent = await tx.issue.findFirst({
      where: { id: issue.parentId, projectId },
      select: { id: true, parentId: true, type: { select: { isEpic: true, isSubtask: true } } },
    })
    if (parent === null) {
      throw new RejectedError('unknown_parent')
    }
    if (parent.id === id) {
      throw new RejectedError('invalid_parent')
    }
    const accepted = isSubtask
      ? !parent.type.isEpic && !parent.type.isSubtask
      : parent.type.isEpic && parent.parentId === null && plain === 0
    if (!accepted) {
      throw new RejectedError('invalid_parent')
    }
  }
  if (isSubtask && issue.children.length > 0) {
    throw new RejectedError('subtask_has_children')
  }
  if (isEpic && subtasks > 0) {
    throw new RejectedError('has_subtasks')
  }
  if (!isEpic && !isSubtask && plain > 0) {
    throw new RejectedError('epic_has_children')
  }
}

/** Le statut d'un ticket qui naît : le premier de la catégorie à faire, sinon le premier du projet. */
export const initialStatus = async (
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<{ id: string; name: string }> =>
  (await tx.issueStatus.findFirst({
    where: { projectId, category: 'todo' },
    orderBy: { position: 'asc' },
    select: { id: true, name: true },
  })) ??
  (await tx.issueStatus.findFirstOrThrow({
    where: { projectId },
    orderBy: { position: 'asc' },
    select: { id: true, name: true },
  }))

/** Vérifie que `typeId` est un type du projet. */
export const assertType = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  typeId: string,
): Promise<{ id: string; name: string; isSubtask: boolean }> => {
  const type = await tx.issueType.findFirst({
    where: { id: typeId, projectId },
    select: { id: true, name: true, isSubtask: true },
  })
  if (type === null) {
    throw new RejectedError('unknown_type')
  }

  return type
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

/** Seul un epic porte une couleur : à appeler une fois le type et la couleur du ticket écrits. */
export const assertEpicColor = async (tx: Prisma.TransactionClient, id: string): Promise<void> => {
  if (
    (await tx.issue.count({ where: { id, epicColor: { not: null }, type: { isEpic: false } } })) > 0
  ) {
    throw new RejectedError('not_epic')
  }
}
