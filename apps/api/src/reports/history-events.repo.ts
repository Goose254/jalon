// -- Imports internes --
import type { ValueEvent } from './engine/progress-series.js'
import type { PrismaService } from '../database/prisma.service.js'

/** Lignes d'historique lues au plus pour un rapport ; au-delà, le rapport le dit (`truncated`). */
export const HISTORY_ROWS_MAX = 100_000

/** Tickets suivis au plus par un rapport d'avancement. */
export const TRACKED_ISSUES_MAX = 5000

type Json = unknown

const refId = (value: Json): string | null =>
  typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string'
    ? value.id
    : null

const numberOrNull = (value: Json): number | null => (typeof value === 'number' ? value : null)

export type IssueHistory = {
  status: Map<string, ValueEvent<string | null>[]>
  points: Map<string, ValueEvent<number | null>[]>
  /** Changements du champ `membershipField` qui touchent l'ensemble suivi (`containerId`), en entrée ou en sortie. */
  membership: Map<string, ValueEvent<boolean>[]>
  truncated: boolean
}

const push = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  map.set(key, [...(map.get(key) ?? []), value])
}

/**
 * Les changements de statut, de points et d'appartenance (`sprint` ou `fixVersion`) des tickets donnés, rangés par
 * ticket du plus ancien au plus récent. Une seule requête.
 */
export const loadIssueHistory = async (
  prisma: PrismaService,
  issueIds: readonly string[],
  membershipField: 'sprint' | 'fixVersion',
  containerId: string,
): Promise<IssueHistory> => {
  const rows = await prisma.issueChange.findMany({
    where: { issueId: { in: [...issueIds] }, field: { in: ['status', 'points', membershipField] } },
    orderBy: [{ issueId: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    take: HISTORY_ROWS_MAX + 1,
    select: { issueId: true, field: true, before: true, after: true, createdAt: true },
  })
  const history: IssueHistory = {
    status: new Map(),
    points: new Map(),
    membership: new Map(),
    truncated: rows.length > HISTORY_ROWS_MAX,
  }
  for (const row of rows.slice(0, HISTORY_ROWS_MAX)) {
    if (row.field === 'status') {
      push(history.status, row.issueId, {
        at: row.createdAt,
        before: refId(row.before),
        after: refId(row.after),
      })
    } else if (row.field === 'points') {
      push(history.points, row.issueId, {
        at: row.createdAt,
        before: numberOrNull(row.before),
        after: numberOrNull(row.after),
      })
    } else if (refId(row.before) === containerId || refId(row.after) === containerId) {
      push(history.membership, row.issueId, {
        at: row.createdAt,
        before: refId(row.before) === containerId,
        after: refId(row.after) === containerId,
      })
    }
  }

  return history
}
