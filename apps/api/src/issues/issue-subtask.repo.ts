// -- Imports internes --
import { toChangeData } from './issue-data.repo.js'
import type { IssueFields } from './issue.types.js'
import type { Prisma } from '../database/generated/client.js'

type Ref = { id: string; name: string } | null

/** Sprint et version d'un ticket avant une écriture, pour que ses sous-tâches qui les partageaient le suivent. */
export type Placement = { sprintId: string | null; fixVersionId: string | null }

/**
 * Sprint et version d'un ticket qui naît : ceux de la requête quand elle les nomme (`null` compris), sinon, pour une
 * sous-tâche, ceux de son parent tant qu'ils acceptent encore des tickets (sprint non clos, version non archivée).
 */
export const inheritedPlacement = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  isSubtask: boolean,
  input: { parentId: string | null; sprintId?: string | null; fixVersionId?: string | null },
): Promise<Placement> => {
  const placement: Placement = {
    sprintId: input.sprintId ?? null,
    fixVersionId: input.fixVersionId ?? null,
  }
  if (!isSubtask || input.parentId === null) {
    return placement
  }
  const parent = await tx.issue.findFirst({
    where: { id: input.parentId, projectId },
    select: {
      sprintId: true,
      fixVersionId: true,
      sprint: { select: { state: true } },
      fixVersion: { select: { state: true } },
    },
  })
  if (parent === null) {
    return placement
  }

  return {
    sprintId:
      input.sprintId === undefined && parent.sprint?.state !== 'closed'
        ? parent.sprintId
        : placement.sprintId,
    fixVersionId:
      input.fixVersionId === undefined && parent.fixVersion?.state !== 'archived'
        ? parent.fixVersionId
        : placement.fixVersionId,
  }
}

const refOf = async (
  tx: Prisma.TransactionClient,
  table: 'sprint' | 'version',
  id: string | null,
): Promise<Ref> => {
  if (id === null) {
    return null
  }
  const row =
    table === 'sprint'
      ? await tx.sprint.findUnique({ where: { id }, select: { id: true, name: true } })
      : await tx.version.findUnique({ where: { id }, select: { id: true, name: true } })

  return row
}

/**
 * Quand le sprint ou la version du ticket `parentId` change, ses sous-tâches qui étaient dans le même sprint (ou la
 * même version, ou sans) le suivent ; celles que quelqu'un avait placées ailleurs restent où elles sont, de même que
 * celles d'un sprint clos. Chaque sous-tâche déplacée reçoit sa ligne d'historique.
 */
export const followParent = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  parentId: string,
  before: Placement,
  fields: IssueFields,
  actorId: string | null,
): Promise<void> => {
  const sprintMoves = fields.sprintId !== undefined && fields.sprintId !== before.sprintId
  const versionMoves =
    fields.fixVersionId !== undefined && fields.fixVersionId !== before.fixVersionId
  if (!sprintMoves && !versionMoves) {
    return
  }
  const children = await tx.issue.findMany({
    where: { projectId, parentId, type: { isSubtask: true } },
    select: { id: true, sprintId: true, fixVersionId: true, sprint: { select: { state: true } } },
  })
  const bySprint = sprintMoves
    ? children.filter(
        (child) => child.sprintId === before.sprintId && child.sprint?.state !== 'closed',
      )
    : []
  const byVersion = versionMoves
    ? children.filter((child) => child.fixVersionId === before.fixVersionId)
    : []
  if (bySprint.length > 0) {
    await tx.issue.updateMany({
      where: { id: { in: bySprint.map((child) => child.id) } },
      data: { sprintId: fields.sprintId ?? null, version: { increment: 1 } },
    })
    const rows = {
      before: await refOf(tx, 'sprint', before.sprintId),
      after: await refOf(tx, 'sprint', fields.sprintId ?? null),
    }
    await tx.issueChange.createMany({
      data: bySprint.map((child) => toChangeData(child.id, actorId, { field: 'sprint', ...rows })),
    })
  }
  if (byVersion.length > 0) {
    await tx.issue.updateMany({
      where: { id: { in: byVersion.map((child) => child.id) } },
      data: { fixVersionId: fields.fixVersionId ?? null, version: { increment: 1 } },
    })
    const rows = {
      before: await refOf(tx, 'version', before.fixVersionId),
      after: await refOf(tx, 'version', fields.fixVersionId ?? null),
    }
    await tx.issueChange.createMany({
      data: byVersion.map((child) =>
        toChangeData(child.id, actorId, { field: 'fixVersion', ...rows }),
      ),
    })
  }
}
