// -- Imports internes --
import type { SprintTotals, SprintView } from './sprint.types.js'
import type { Prisma } from '../../database/generated/client.js'
import { fromDay } from '../shared/planning-date.js'

export const SPRINT_SELECT = {
  id: true,
  name: true,
  goal: true,
  state: true,
  position: true,
  startDate: true,
  endDate: true,
  startedAt: true,
  completedAt: true,
} as const

const NO_TOTALS: SprintTotals = { issues: 0, points: 0, doneIssues: 0, donePoints: 0 }

type SprintRow = {
  id: string
  name: string
  goal: string
  state: SprintView['state']
  position: number
  startDate: Date | null
  endDate: Date | null
  startedAt: Date | null
  completedAt: Date | null
}

type TotalsRow = {
  sprint_id: string
  n: number
  points: number
  done_n: number
  done_points: number
}

/** Tickets et points de chaque sprint du projet, sommés par la base en une seule requête. */
export const sprintTotals = async (
  db: Prisma.TransactionClient,
  projectId: string,
): Promise<Map<string, SprintTotals>> => {
  const rows = await db.$queryRaw<TotalsRow[]>`
    SELECT i."sprint_id", COUNT(*)::int AS n, COALESCE(SUM(i."points"), 0)::float8 AS points,
           COUNT(*) FILTER (WHERE s."category" = 'done')::int AS done_n,
           COALESCE(SUM(i."points") FILTER (WHERE s."category" = 'done'), 0)::float8 AS done_points
    FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
    WHERE i."project_id" = ${projectId}::uuid AND i."sprint_id" IS NOT NULL
    GROUP BY i."sprint_id"`

  return new Map(
    rows.map((row) => [
      row.sprint_id,
      { issues: row.n, points: row.points, doneIssues: row.done_n, donePoints: row.done_points },
    ]),
  )
}

export const toSprintView = (
  row: SprintRow,
  totals: ReadonlyMap<string, SprintTotals>,
): SprintView => ({
  ...row,
  startDate: fromDay(row.startDate),
  endDate: fromDay(row.endDate),
  totals: totals.get(row.id) ?? NO_TOTALS,
})

const ORDER = { active: 0, planned: 1, closed: 2 } as const

/** Les sprints du projet : l'actif, les planifiés dans leur ordre, puis les clos du plus récent au plus ancien. */
export const listSprintViews = async (
  db: Prisma.TransactionClient,
  projectId: string,
): Promise<SprintView[]> => {
  const [rows, totals] = await Promise.all([
    db.sprint.findMany({ where: { projectId }, select: SPRINT_SELECT }),
    sprintTotals(db, projectId),
  ])

  return rows
    .map((row) => toSprintView(row, totals))
    .sort(
      (a, b) =>
        ORDER[a.state] - ORDER[b.state] ||
        (a.state === 'closed'
          ? (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0)
          : a.position - b.position),
    )
}

export const loadSprintView = async (
  db: Prisma.TransactionClient,
  projectId: string,
  id: string,
): Promise<SprintView | null> => {
  const row = await db.sprint.findFirst({ where: { id, projectId }, select: SPRINT_SELECT })

  return row === null ? null : toSprintView(row, await sprintTotals(db, projectId))
}
