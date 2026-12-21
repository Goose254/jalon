// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { addDays, daysBetween } from './engine/days.js'
import type { Day } from './engine/days.js'
import {
  OVERVIEW_STALLED_DAYS,
  readDue,
  readStalled,
  readWorkload,
} from './overview-tickets.repo.js'
import type { OverviewStatus, OverviewTotals, ProjectOverview } from './overview.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { fromDay } from '../planning/shared/planning-date.js'

/** Jours après aujourd'hui que couvre « échéance proche », aujourd'hui compris. */
export const OVERVIEW_SOON_DAYS = 7

const NO_TOTALS: OverviewTotals = { issues: 0, points: 0, doneIssues: 0, donePoints: 0 }

type StatusRow = { id: string; name: string; category: IssueStatusCategory; n: number }

type TotalsRow = {
  sprint_n: number
  sprint_points: number
  sprint_done_n: number
  sprint_done_points: number
  version_n: number
  version_points: number
  version_done_n: number
  version_done_points: number
}

/**
 * Le tableau de bord d'un projet, en un nombre fixe de requêtes d'agrégat quel que soit le nombre de tickets : les
 * statuts et leurs tickets, le sprint actif et la prochaine version (puis leurs totaux en une requête), les
 * échéances, les tickets stagnants et la charge par responsable. Les tickets archivés ne comptent nulle part.
 */
@Injectable()
export class ProjectOverviewRepo {
  constructor(private readonly prisma: PrismaService) {}

  async read(projectId: string, today: Day): Promise<ProjectOverview> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { key: true, sprintsEnabled: true },
    })
    if (project === null) {
      throw new NotFoundException()
    }
    const [statuses, sprint, version, due, stalled, workload] = await Promise.all([
      this.statuses(projectId),
      project.sprintsEnabled
        ? this.prisma.sprint.findFirst({
            where: { projectId, state: 'active' },
            select: { id: true, name: true, startDate: true, endDate: true },
          })
        : null,
      // La plus proche à livrer : par date de livraison, une version sans date venant après celles qui en ont une.
      this.prisma.version.findFirst({
        where: { projectId, state: 'unreleased' },
        orderBy: [{ releaseDate: { sort: 'asc', nulls: 'last' } }, { name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, releaseDate: true },
      }),
      readDue(this.prisma, projectId, project.key, today, addDays(today, OVERVIEW_SOON_DAYS)),
      readStalled(this.prisma, projectId, project.key, addDays(today, -OVERVIEW_STALLED_DAYS)),
      readWorkload(this.prisma, projectId),
    ])
    const totals = await this.totals(projectId, sprint?.id ?? null, version?.id ?? null)
    const categories: Record<IssueStatusCategory, number> = { todo: 0, in_progress: 0, done: 0 }
    for (const status of statuses) {
      categories[status.category] += status.count
    }
    const endDate = fromDay(sprint?.endDate ?? null)

    return {
      today,
      sprintsEnabled: project.sprintsEnabled,
      statuses,
      categories,
      sprint:
        sprint === null
          ? null
          : {
              id: sprint.id,
              name: sprint.name,
              startDate: fromDay(sprint.startDate),
              endDate,
              daysLeft: endDate === null ? null : daysBetween(today, endDate),
              totals: totals.sprint,
            },
      due,
      stalled,
      version:
        version === null
          ? null
          : {
              id: version.id,
              name: version.name,
              releaseDate: fromDay(version.releaseDate),
              totals: totals.version,
            },
      workload,
    }
  }

  /** Les statuts dans l'ordre du workflow, chacun avec ses tickets actifs. */
  private async statuses(projectId: string): Promise<OverviewStatus[]> {
    const rows = await this.prisma.$queryRaw<StatusRow[]>`
      SELECT s."id", s."name", s."category", COUNT(i."id")::int AS n
      FROM "issue_status" s
        LEFT JOIN "issue" i ON i."status_id" = s."id" AND i."archived_at" IS NULL
      WHERE s."project_id" = ${projectId}::uuid
      GROUP BY s."id"
      ORDER BY s."position", s."created_at", s."id"`

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      count: row.n,
    }))
  }

  /** Tickets et points actifs du sprint et de la version, sommés par la base en une requête. */
  private async totals(
    projectId: string,
    sprintId: string | null,
    versionId: string | null,
  ): Promise<{ sprint: OverviewTotals; version: OverviewTotals }> {
    if (sprintId === null && versionId === null) {
      return { sprint: NO_TOTALS, version: NO_TOTALS }
    }
    const [row] = await this.prisma.$queryRaw<TotalsRow[]>`
      SELECT
        COUNT(*) FILTER (WHERE i."sprint_id" = ${sprintId}::uuid)::int AS sprint_n,
        COALESCE(SUM(i."points") FILTER (WHERE i."sprint_id" = ${sprintId}::uuid), 0)::float8 AS sprint_points,
        COUNT(*) FILTER (WHERE i."sprint_id" = ${sprintId}::uuid AND s."category" = 'done')::int AS sprint_done_n,
        COALESCE(SUM(i."points") FILTER (WHERE i."sprint_id" = ${sprintId}::uuid AND s."category" = 'done'), 0)::float8
          AS sprint_done_points,
        COUNT(*) FILTER (WHERE i."version_id" = ${versionId}::uuid)::int AS version_n,
        COALESCE(SUM(i."points") FILTER (WHERE i."version_id" = ${versionId}::uuid), 0)::float8 AS version_points,
        COUNT(*) FILTER (WHERE i."version_id" = ${versionId}::uuid AND s."category" = 'done')::int AS version_done_n,
        COALESCE(SUM(i."points") FILTER (WHERE i."version_id" = ${versionId}::uuid AND s."category" = 'done'), 0)::float8
          AS version_done_points
      FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
      WHERE i."project_id" = ${projectId}::uuid AND i."archived_at" IS NULL
        AND (i."sprint_id" = ${sprintId}::uuid OR i."version_id" = ${versionId}::uuid)`
    if (row === undefined) {
      return { sprint: NO_TOTALS, version: NO_TOTALS }
    }

    return {
      sprint: {
        issues: row.sprint_n,
        points: row.sprint_points,
        doneIssues: row.sprint_done_n,
        donePoints: row.sprint_done_points,
      },
      version: {
        issues: row.version_n,
        points: row.version_points,
        doneIssues: row.version_done_n,
        donePoints: row.version_done_points,
      },
    }
  }
}
