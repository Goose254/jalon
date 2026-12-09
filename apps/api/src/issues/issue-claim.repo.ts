// -- Imports internes --
import { ISSUE_SELECT, toIssueView } from './issue-record.js'
import { RejectedError } from './issue-structure.repo.js'
import type { IssueView } from './issue.types.js'
import type { Prisma } from '../database/generated/client.js'
import { loadDefinitions } from '../fields/field-definitions.repo.js'

/**
 * Prend le ticket si la version correspond ; sinon dit s'il existe encore (version périmée) ou non. Un ticket archivé
 * ne se prend pas : le refus `issue_archived` défait la transaction de l'écriture.
 */
export const claimIssue = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  id: string,
  version: number,
  data: Prisma.IssueUncheckedUpdateManyInput,
): Promise<'claimed' | 'stale' | 'not_found'> => {
  const result = await tx.issue.updateMany({
    where: { id, projectId, version, archivedAt: null },
    data: { ...data, version: { increment: 1 } },
  })
  if (result.count > 0) {
    return 'claimed'
  }
  const current = await tx.issue.findFirst({
    where: { id, projectId },
    select: { archivedAt: true },
  })
  if (current?.archivedAt != null) {
    throw new RejectedError('issue_archived')
  }

  return current === null ? 'not_found' : 'stale'
}

/** Le ticket tel que les routes le servent, lu dans la transaction. */
export const readIssue = async (tx: Prisma.TransactionClient, id: string): Promise<IssueView> => {
  const row = await tx.issue.findUniqueOrThrow({ where: { id }, select: ISSUE_SELECT })

  return toIssueView(row, await loadDefinitions(tx, row.projectId))
}

/** Les tickets `where` du projet, lus en une requête dans la transaction, dans l'ordre de leur identifiant. */
export const readIssues = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  where: Prisma.IssueWhereInput,
): Promise<IssueView[]> => {
  const rows = await tx.issue.findMany({
    where: { ...where, projectId },
    select: ISSUE_SELECT,
    orderBy: { id: 'asc' },
  })
  if (rows.length === 0) {
    return []
  }
  const definitions = await loadDefinitions(tx, projectId)

  return rows.map((row) => toIssueView(row, definitions))
}
