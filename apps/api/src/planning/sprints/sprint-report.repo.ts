// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { loadSprintView } from './sprint-view.repo.js'
import type { SprintReport, SprintReportIssue, SprintTally } from './sprint.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { Refusal } from '../shared/refusal.js'

/** Tickets listés au plus dans un rapport ; les totaux portent sur tous. */
export const REPORT_ISSUES_MAX = 500

type PhaseRow = { phase: 'start' | 'end'; done: boolean; n: number; points: number }
type DiffRow = { kind: 'added' | 'removed'; n: number; points: number }

const tally = (rows: readonly PhaseRow[], phase: string, done?: boolean): SprintTally => {
  const matching = rows.filter(
    (row) => row.phase === phase && (done === undefined || row.done === done),
  )

  return {
    issues: matching.reduce((sum, row) => sum + row.n, 0),
    points: matching.reduce((sum, row) => sum + row.points, 0),
  }
}

const keyNumber = (key: string): number => Number(key.slice(key.lastIndexOf('-') + 1))

/** Le rapport d'un sprint clos : les totaux sont sommés par la base dans les photos de départ et de fin. */
@Injectable()
export class SprintReportRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** `null` quand le sprint n'est pas du projet ; un sprint qui n'est pas clos n'a pas de rapport. */
  async report(projectId: string, id: string): Promise<SprintReport | null> {
    const sprint = await loadSprintView(this.prisma, projectId, id)
    if (sprint === null) {
      return null
    }
    if (sprint.state !== 'closed') {
      throw new Refusal('sprint_not_closed')
    }
    const [phases, diffs, rows] = await Promise.all([
      this.prisma.$queryRaw<PhaseRow[]>`
        SELECT "phase", "done", COUNT(*)::int AS n, COALESCE(SUM("points"), 0)::float8 AS points
        FROM "sprint_issue_snapshot" WHERE "sprint_id" = ${id}::uuid GROUP BY "phase", "done"`,
      this.prisma.$queryRaw<DiffRow[]>`
        SELECT 'added' AS kind, COUNT(*)::int AS n, COALESCE(SUM(e."points"), 0)::float8 AS points
        FROM "sprint_issue_snapshot" e
        WHERE e."sprint_id" = ${id}::uuid AND e."phase" = 'end'
          AND NOT EXISTS (SELECT 1 FROM "sprint_issue_snapshot" s
                          WHERE s."sprint_id" = e."sprint_id" AND s."phase" = 'start' AND s."issue_key" = e."issue_key")
        UNION ALL
        SELECT 'removed', COUNT(*)::int, COALESCE(SUM(s."points"), 0)::float8
        FROM "sprint_issue_snapshot" s
        WHERE s."sprint_id" = ${id}::uuid AND s."phase" = 'start'
          AND NOT EXISTS (SELECT 1 FROM "sprint_issue_snapshot" e
                          WHERE e."sprint_id" = s."sprint_id" AND e."phase" = 'end' AND e."issue_key" = s."issue_key")`,
      this.prisma.sprintIssueSnapshot.findMany({
        where: { sprintId: id },
        orderBy: { id: 'asc' },
        take: REPORT_ISSUES_MAX * 2,
        select: {
          phase: true,
          issueId: true,
          issueKey: true,
          title: true,
          points: true,
          done: true,
        },
      }),
    ])
    const byKey = new Map<string, SprintReportIssue>()
    for (const row of rows) {
      const known = byKey.get(row.issueKey)
      byKey.set(row.issueKey, {
        issueId: row.issueId ?? known?.issueId ?? null,
        key: row.issueKey,
        title: row.title,
        points: row.points?.toNumber() ?? known?.points ?? null,
        committed: (known?.committed ?? false) || row.phase === 'start',
        present: (known?.present ?? false) || row.phase === 'end',
        done: row.phase === 'end' ? row.done : (known?.done ?? false),
      })
    }
    const issues = [...byKey.values()]
      .sort((a, b) => keyNumber(a.key) - keyNumber(b.key))
      .slice(0, REPORT_ISSUES_MAX)
    const committed = tally(phases, 'start')
    const added = diffs.find((row) => row.kind === 'added') ?? { n: 0, points: 0 }
    const removed = diffs.find((row) => row.kind === 'removed') ?? { n: 0, points: 0 }

    return {
      sprint,
      committed,
      completed: tally(phases, 'end', true),
      carriedOver: tally(phases, 'end', false),
      added: { issues: added.n, points: added.points },
      removed: { issues: removed.n, points: removed.points },
      issues,
      beyond: Math.max(0, committed.issues + added.n - issues.length),
    }
  }
}
