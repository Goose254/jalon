// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { computeCycleTime } from './engine/cycle-time.js'
import type { CycleRow } from './engine/cycle-time.js'
import { addDays } from './engine/days.js'
import type { CycleQuery } from './reports.schemas.js'
import type { CycleReport } from './reports.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Tickets terminés lus au plus pour un rapport de durée ; au-delà, le rapport le dit. */
export const CYCLE_ROWS_MAX = 5000

/** Durée par défaut de la période, en jours. */
export const CYCLE_DEFAULT_DAYS = 90

type Row = { key_number: number; title: string; started_at: Date | null; finished_at: Date }

/**
 * Durée de traitement : de la première entrée d'un ticket dans un statut « en cours » à sa dernière entrée dans un
 * statut « terminé », pour les tickets aujourd'hui terminés dont cette dernière entrée tombe dans la période. Un
 * ticket rouvert puis terminé de nouveau garde son premier départ. Les catégories sont celles d'aujourd'hui.
 */
@Injectable()
export class CycleRepo {
  constructor(private readonly prisma: PrismaService) {}

  async report(
    projectId: string,
    projectKey: string,
    query: CycleQuery,
    today: string,
    timeZone: string,
  ): Promise<CycleReport> {
    const to = query.to ?? today
    const from = query.from ?? addDays(to, -(CYCLE_DEFAULT_DAYS - 1))
    const rows = await this.prisma.$queryRaw<Row[]>`
      WITH entries AS (
        SELECT c."issue_id", c."created_at" AS at, c."after"->>'id' AS status_id
        FROM "issue_change" c JOIN "issue" i ON i."id" = c."issue_id"
        WHERE i."project_id" = ${projectId}::uuid AND c."field" = 'status'
        UNION ALL
        SELECT c."issue_id", c."created_at", c."after"->'status'->>'id'
        FROM "issue_change" c JOIN "issue" i ON i."id" = c."issue_id"
        WHERE i."project_id" = ${projectId}::uuid AND c."field" = 'created'
      ),
      categorised AS (
        SELECT e."issue_id", e.at, s."category" FROM entries e JOIN "issue_status" s ON s."id"::text = e.status_id
      )
      SELECT i."number" AS key_number, i."title",
        MIN(k.at) FILTER (WHERE k."category" = 'in_progress') AS started_at,
        MAX(k.at) FILTER (WHERE k."category" = 'done') AS finished_at
      FROM "issue" i
        JOIN "issue_status" cur ON cur."id" = i."status_id" AND cur."category" = 'done'
        JOIN "issue_type" t ON t."id" = i."type_id" AND NOT t."is_epic"
        JOIN categorised k ON k."issue_id" = i."id"
      WHERE i."project_id" = ${projectId}::uuid
      GROUP BY i."id"
      HAVING (MAX(k.at) FILTER (WHERE k."category" = 'done') AT TIME ZONE ${timeZone})::date
        BETWEEN ${from}::date AND ${to}::date
      ORDER BY MAX(k.at) FILTER (WHERE k."category" = 'done') DESC, i."number" DESC
      LIMIT ${CYCLE_ROWS_MAX + 1}`
    const cycleRows: CycleRow[] = rows.slice(0, CYCLE_ROWS_MAX).map((row) => ({
      key: `${projectKey}-${row.key_number}`,
      title: row.title,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
    }))

    return { from, to, truncated: rows.length > CYCLE_ROWS_MAX, ...computeCycleTime(cycleRows) }
  }
}
