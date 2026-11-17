// -- Imports internes --
import type { RankCursor } from './rank-cursor.js'
import type { Prisma } from '../../database/generated/client.js'
import { loadDefinitions } from '../../fields/field-definitions.repo.js'
import { ISSUE_SELECT, toIssueView } from '../../issues/issue-record.js'
import type { IssueView } from '../../issues/issue.types.js'

/** Les tickets désignés, dans l'ordre de `ids` ; un identifiant qui n'existe plus est ignoré. */
export const issuesInOrder = async (
  db: Prisma.TransactionClient,
  projectId: string,
  ids: readonly string[],
): Promise<IssueView[]> => {
  if (ids.length === 0) {
    return []
  }
  const [rows, definitions] = await Promise.all([
    db.issue.findMany({ where: { projectId, id: { in: [...ids] } }, select: ISSUE_SELECT }),
    loadDefinitions(db, projectId),
  ])
  const byId = new Map(rows.map((row) => [row.id, toIssueView(row, definitions)]))

  return ids.flatMap((id) => byId.get(id) ?? [])
}

/** Condition Prisma des tickets qui suivent le curseur dans l'ordre du rang. */
export const afterRankWhere = (cursor: RankCursor): Prisma.IssueWhereInput => ({
  OR: [{ rank: { gt: cursor.rank } }, { rank: cursor.rank, number: { gt: cursor.number } }],
})
