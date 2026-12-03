// -- Imports internes --
import type { PlannedStatus, PlannedType } from './jira-types.js'
import type { Prisma } from '../../database/generated/client.js'

export type WorkflowIds = {
  /** Nom du type (ou du statut) de Jira vers l'identifiant du type (ou statut) de Jalon. */
  types: Map<string, string>
  statuses: Map<string, string>
}

/**
 * Prépare les types et statuts que les tickets utiliseront : ceux qui existent déjà sont repris, les autres sont créés
 * en fin de liste. Un statut neuf reçoit sa transition « depuis n'importe quel statut », ouverte à tous.
 */
export const ensureWorkflow = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  planned: { types: PlannedType[]; statuses: PlannedStatus[] },
): Promise<WorkflowIds> => {
  const types = await tx.issueType.findMany({
    where: { projectId },
    select: { id: true, name: true, position: true },
  })
  let typePosition = Math.max(-1, ...types.map((type) => type.position)) + 1
  const typeIds = new Map<string, string>()
  for (const type of planned.types) {
    let found = types.find((candidate) => candidate.name === type.target)
    if (found === undefined) {
      found = await tx.issueType.create({
        data: {
          projectId,
          name: type.target,
          icon: type.isEpic ? 'epic' : type.isSubtask ? 'subtask' : 'task',
          color: type.isEpic ? 'violet' : type.isSubtask ? 'grey' : 'blue',
          isEpic: type.isEpic,
          isSubtask: type.isSubtask,
          position: typePosition,
        },
        select: { id: true, name: true, position: true },
      })
      typePosition += 1
      types.push(found)
    }
    typeIds.set(type.jiraName, found.id)
  }
  const statuses = await tx.issueStatus.findMany({
    where: { projectId },
    select: { id: true, name: true, position: true },
  })
  let statusPosition = Math.max(-1, ...statuses.map((status) => status.position)) + 1
  const statusIds = new Map<string, string>()
  for (const status of planned.statuses) {
    let found = statuses.find((candidate) => candidate.name === status.target)
    if (found === undefined) {
      found = await tx.issueStatus.create({
        data: {
          projectId,
          name: status.target,
          category: status.category,
          position: statusPosition,
        },
        select: { id: true, name: true, position: true },
      })
      statusPosition += 1
      statuses.push(found)
      await tx.workflowTransition.create({
        data: { projectId, name: status.target, fromStatusId: null, toStatusId: found.id },
      })
    }
    statusIds.set(status.jiraName, found.id)
  }

  return { types: typeIds, statuses: statusIds }
}
