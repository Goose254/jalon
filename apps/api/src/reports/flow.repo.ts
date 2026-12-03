// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { computeCumulativeFlow } from './engine/cumulative-flow.js'
import type { FlowDelta } from './engine/cumulative-flow.js'
import { addDays } from './engine/days.js'
import type { FlowQuery } from './reports.schemas.js'
import type { FlowReport } from './reports.types.js'
import { PrismaService } from '../database/prisma.service.js'

type Row = { day: string | null; status_id: string; name: string | null; delta: number }

/** Durée par défaut de la période du flux cumulé, en jours. */
export const FLOW_DEFAULT_DAYS = 30

/**
 * Flux cumulé : les variations du nombre de tickets de chaque statut par jour, additionnées par la base depuis
 * l'historique (création, puis chaque changement de statut), les jours antérieurs à la période formant la base de départ.
 * Les epics sont exclus. Les sous-tickets comptent comme des tickets.
 */
@Injectable()
export class FlowRepo {
  constructor(private readonly prisma: PrismaService) {}

  async report(
    projectId: string,
    query: FlowQuery,
    today: string,
    timeZone: string,
  ): Promise<FlowReport> {
    const to = query.to ?? today
    const from = query.from ?? addDays(to, -(FLOW_DEFAULT_DAYS - 1))
    const [rows, statuses] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
        WITH ev AS (
          SELECT i."created_at" AS at,
            COALESCE((SELECT c."before"->>'id' FROM "issue_change" c
                      WHERE c."issue_id" = i."id" AND c."field" = 'status'
                      ORDER BY c."created_at", c."id" LIMIT 1), i."status_id"::text) AS status_id,
            NULL::text AS name, 1 AS delta
          FROM "issue" i JOIN "issue_type" t ON t."id" = i."type_id"
          WHERE i."project_id" = ${projectId}::uuid AND NOT t."is_epic"
          UNION ALL
          SELECT c."created_at", c."before"->>'id', c."before"->>'name', -1
          FROM "issue_change" c JOIN "issue" i ON i."id" = c."issue_id" JOIN "issue_type" t ON t."id" = i."type_id"
          WHERE i."project_id" = ${projectId}::uuid AND NOT t."is_epic" AND c."field" = 'status'
            AND c."before"->>'id' IS NOT NULL
          UNION ALL
          SELECT c."created_at", c."after"->>'id', c."after"->>'name', 1
          FROM "issue_change" c JOIN "issue" i ON i."id" = c."issue_id" JOIN "issue_type" t ON t."id" = i."type_id"
          WHERE i."project_id" = ${projectId}::uuid AND NOT t."is_epic" AND c."field" = 'status'
            AND c."after"->>'id' IS NOT NULL
        )
        SELECT CASE WHEN (ev.at AT TIME ZONE ${timeZone})::date < ${from}::date THEN NULL
                    ELSE (ev.at AT TIME ZONE ${timeZone})::date::text END AS day,
          ev."status_id", MAX(ev."name") AS name, SUM(ev."delta")::int AS delta
        FROM ev
        WHERE (ev.at AT TIME ZONE ${timeZone})::date <= ${to}::date
        GROUP BY 1, 2`,
      this.prisma.issueStatus.findMany({
        where: { projectId },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, name: true, category: true },
      }),
    ])
    const deltas: FlowDelta[] = rows.map((row) => ({
      day: row.day,
      statusId: row.status_id,
      name: row.name,
      delta: row.delta,
    }))

    return {
      from,
      to,
      group: query.group,
      ...computeCumulativeFlow(deltas, statuses, from, to, query.group),
    }
  }
}
