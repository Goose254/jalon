// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { round1 } from './engine/days.js'
import type { VelocityQuery } from './reports.schemas.js'
import type { VelocityReport } from './reports.types.js'
import { PrismaService } from '../database/prisma.service.js'

type Row = {
  id: string
  name: string
  completed_at: Date
  committed_issues: number
  committed_points: number
  completed_issues: number
  completed_points: number
}

/** Vélocité : l'engagé et le terminé des derniers sprints clos, sommés par la base dans les photos de départ et de fin. */
@Injectable()
export class VelocityRepo {
  constructor(private readonly prisma: PrismaService) {}

  async report(projectId: string, query: VelocityQuery): Promise<VelocityReport> {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM (
        SELECT sp."id", sp."name", sp."completed_at",
          COUNT(*) FILTER (WHERE ss."phase" = 'start')::int AS committed_issues,
          COALESCE(SUM(ss."points") FILTER (WHERE ss."phase" = 'start'), 0)::float8 AS committed_points,
          COUNT(*) FILTER (WHERE ss."phase" = 'end' AND ss."done")::int AS completed_issues,
          COALESCE(SUM(ss."points") FILTER (WHERE ss."phase" = 'end' AND ss."done"), 0)::float8 AS completed_points
        FROM "sprint" sp LEFT JOIN "sprint_issue_snapshot" ss ON ss."sprint_id" = sp."id"
        WHERE sp."project_id" = ${projectId}::uuid AND sp."state" = 'closed' AND sp."completed_at" IS NOT NULL
        GROUP BY sp."id"
        ORDER BY sp."completed_at" DESC, sp."id" DESC
        LIMIT ${query.limit}) recent
      ORDER BY "completed_at" ASC, "id" ASC`
    const sprints = rows.map((row) => ({
      id: row.id,
      name: row.name,
      completedAt: row.completed_at.toISOString(),
      committed: { issues: row.committed_issues, points: round1(row.committed_points) },
      completed: { issues: row.completed_issues, points: round1(row.completed_points) },
    }))
    const total = (pick: (sprint: (typeof sprints)[number]) => number): number =>
      sprints.reduce((sum, sprint) => sum + pick(sprint), 0)

    return {
      sprints,
      average:
        sprints.length === 0
          ? null
          : {
              committedPoints: round1(total((sprint) => sprint.committed.points) / sprints.length),
              completedPoints: round1(total((sprint) => sprint.completed.points) / sprints.length),
            },
    }
  }
}
