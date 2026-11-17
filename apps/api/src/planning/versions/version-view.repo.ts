// -- Imports internes --
import type { VersionTotals, VersionView } from './version.types.js'
import type { Prisma } from '../../database/generated/client.js'
import { fromDay } from '../shared/planning-date.js'

export const VERSION_SELECT = {
  id: true,
  name: true,
  description: true,
  startDate: true,
  releaseDate: true,
  state: true,
  releasedAt: true,
} as const

/** Versions listées au plus ; un projet n'en a pas autant en pratique. */
export const VERSIONS_MAX = 500

const NO_TOTALS: VersionTotals = { issues: 0, points: 0, doneIssues: 0, donePoints: 0 }

type VersionRow = {
  id: string
  name: string
  description: string
  startDate: Date | null
  releaseDate: Date | null
  state: VersionView['state']
  releasedAt: Date | null
}

type TotalsRow = {
  version_id: string
  n: number
  points: number
  done_n: number
  done_points: number
}

/** Tickets et points de chaque version du projet, sommés par la base en une seule requête. */
const versionTotals = async (
  db: Prisma.TransactionClient,
  projectId: string,
): Promise<Map<string, VersionTotals>> => {
  const rows = await db.$queryRaw<TotalsRow[]>`
    SELECT i."version_id", COUNT(*)::int AS n, COALESCE(SUM(i."points"), 0)::float8 AS points,
           COUNT(*) FILTER (WHERE s."category" = 'done')::int AS done_n,
           COALESCE(SUM(i."points") FILTER (WHERE s."category" = 'done'), 0)::float8 AS done_points
    FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
    WHERE i."project_id" = ${projectId}::uuid AND i."version_id" IS NOT NULL
    GROUP BY i."version_id"`

  return new Map(
    rows.map((row) => [
      row.version_id,
      { issues: row.n, points: row.points, doneIssues: row.done_n, donePoints: row.done_points },
    ]),
  )
}

const toVersionView = (
  row: VersionRow,
  totals: ReadonlyMap<string, VersionTotals>,
): VersionView => ({
  ...row,
  startDate: fromDay(row.startDate),
  releaseDate: fromDay(row.releaseDate),
  totals: totals.get(row.id) ?? NO_TOTALS,
})

const STATE_ORDER = { unreleased: 0, released: 1, archived: 2 } as const

/** Les versions du projet : à livrer d'abord (par date de livraison), puis livrées, puis archivées. */
export const listVersionViews = async (
  db: Prisma.TransactionClient,
  projectId: string,
  states?: readonly VersionRow['state'][],
): Promise<VersionView[]> => {
  const [rows, totals] = await Promise.all([
    db.version.findMany({
      where: { projectId, ...(states === undefined ? {} : { state: { in: [...states] } }) },
      select: VERSION_SELECT,
      take: VERSIONS_MAX,
    }),
    versionTotals(db, projectId),
  ])

  return rows
    .map((row) => toVersionView(row, totals))
    .sort(
      (a, b) =>
        STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
        (a.releaseDate ?? '9999-12-31').localeCompare(b.releaseDate ?? '9999-12-31') ||
        a.name.localeCompare(b.name),
    )
}

export const loadVersionView = async (
  db: Prisma.TransactionClient,
  projectId: string,
  id: string,
): Promise<VersionView | null> => {
  const row = await db.version.findFirst({ where: { id, projectId }, select: VERSION_SELECT })

  return row === null ? null : toVersionView(row, await versionTotals(db, projectId))
}
