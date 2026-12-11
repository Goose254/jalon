// -- Imports bibliothèques --
import { TIME_EXPORT_MAX } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { TimeExportRow, TimeReportRow, TimeViewer } from './time.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'
import { fromDay } from '../planning/shared/planning-date.js'

/** La période et le projet d'un rapport. */
export type TimeRange = { projectId: string; from: string; to: string }

/** Les saisies du projet sur la période ; sans `seesAll`, celles de l'appelant seulement. */
const scope = (range: TimeRange, viewer: TimeViewer): Prisma.Sql => Prisma.sql`
  i."project_id" = ${range.projectId}::uuid
  AND w."worked_on" BETWEEN ${range.from}::date AND ${range.to}::date
  AND ${viewer.seesAll ? Prisma.sql`true` : Prisma.sql`w."user_id" = ${viewer.userId}::uuid`}`

/** L'epic d'un ticket : lui-même, son parent ou le parent de son parent (une sous-tâche sous un ticket d'epic). */
const EPIC_JOINS = Prisma.sql`
  JOIN "issue_type" t ON t."id" = i."type_id"
  LEFT JOIN "issue" pa ON pa."id" = i."parent_id"
  LEFT JOIN "issue_type" pt ON pt."id" = pa."type_id"
  LEFT JOIN "issue" gp ON gp."id" = pa."parent_id"
  LEFT JOIN "issue_type" gt ON gt."id" = gp."type_id"`

const EPIC_ID = Prisma.sql`CASE WHEN t."is_epic" THEN i."id" WHEN pt."is_epic" THEN pa."id" WHEN gt."is_epic" THEN gp."id" END`

type TicketRow = {
  id: string
  number: number
  title: string
  estimate: number | null
  minutes: number
}

type EpicRow = {
  id: string | null
  number: number | null
  title: string | null
  estimate: number | null
  minutes: number
}

type ExportRow = {
  worked_on: Date
  person: string | null
  number: number
  title: string
  epic_number: number | null
  minutes: number
  note: string
}

/**
 * Le rapport de temps d'un projet : une requête d'agrégat par regroupement (plus la lecture des comptes pour le
 * regroupement par personne), quelle que soit la taille de la période. La règle de confidentialité est appliquée ici.
 */
@Injectable()
export class TimeReportRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** La clé du projet et l'état de son suivi du temps ; `null` quand il n'existe pas. */
  project(projectId: string): Promise<{ key: string; timeTrackingEnabled: boolean } | null> {
    return this.prisma.project.findUnique({
      where: { id: projectId },
      select: { key: true, timeTrackingEnabled: true },
    })
  }

  async byPerson(range: TimeRange, viewer: TimeViewer): Promise<TimeReportRow[]> {
    const rows = await this.prisma.$queryRaw<{ user_id: string | null; minutes: number }[]>`
      SELECT w."user_id", SUM(w."minutes")::int AS minutes
      FROM "work_log" w JOIN "issue" i ON i."id" = w."issue_id"
      WHERE ${scope(range, viewer)}
      GROUP BY w."user_id"
      ORDER BY minutes DESC, w."user_id"`
    const ids = rows.flatMap((row) => (row.user_id === null ? [] : [row.user_id]))
    const people = new Map(
      (
        await this.prisma.user.findMany({ where: { id: { in: ids } }, select: USER_REF_SELECT })
      ).map((user) => [user.id, toUserRef(user)]),
    )

    return rows.map((row) => ({
      key: row.user_id ?? 'none',
      minutes: row.minutes,
      person: row.user_id === null ? null : (people.get(row.user_id) ?? null),
    }))
  }

  async byTicket(
    range: TimeRange,
    viewer: TimeViewer,
    projectKey: string,
  ): Promise<TimeReportRow[]> {
    const rows = await this.prisma.$queryRaw<TicketRow[]>`
      SELECT i."id", i."number", i."title", i."time_estimate_minutes" AS estimate,
        SUM(w."minutes")::int AS minutes
      FROM "work_log" w JOIN "issue" i ON i."id" = w."issue_id"
      WHERE ${scope(range, viewer)}
      GROUP BY i."id"
      ORDER BY minutes DESC, i."number"`

    return rows.map((row) => ({
      key: row.id,
      minutes: row.minutes,
      estimateMinutes: row.estimate,
      ticket: { number: row.number, key: `${projectKey}-${String(row.number)}`, title: row.title },
    }))
  }

  /** Par epic ; l'estimation d'un epic est la somme de celles de l'epic, de ses tickets et de leurs sous-tâches. */
  async byEpic(range: TimeRange, viewer: TimeViewer, projectKey: string): Promise<TimeReportRow[]> {
    const rows = await this.prisma.$queryRaw<EpicRow[]>`
      WITH logged AS (
        SELECT ${EPIC_ID} AS epic_id, w."minutes"
        FROM "work_log" w JOIN "issue" i ON i."id" = w."issue_id" ${EPIC_JOINS}
        WHERE ${scope(range, viewer)}
      )
      SELECT e."id", e."number", e."title", SUM(l."minutes")::int AS minutes,
        (SELECT SUM(x."time_estimate_minutes")::int FROM "issue" x LEFT JOIN "issue" xp ON xp."id" = x."parent_id"
          WHERE x."id" = e."id" OR x."parent_id" = e."id" OR xp."parent_id" = e."id") AS estimate
      FROM logged l LEFT JOIN "issue" e ON e."id" = l."epic_id"
      GROUP BY e."id"
      ORDER BY minutes DESC, e."number" NULLS LAST`

    return rows.map((row) =>
      row.id === null
        ? { key: 'none', minutes: row.minutes, estimateMinutes: null, epic: null }
        : {
            key: row.id,
            minutes: row.minutes,
            estimateMinutes: row.estimate,
            epic: {
              number: row.number as number,
              key: `${projectKey}-${String(row.number)}`,
              title: row.title as string,
            },
          },
    )
  }

  /** Par semaine, du lundi au dimanche, dans l'ordre des semaines. */
  async byWeek(range: TimeRange, viewer: TimeViewer): Promise<TimeReportRow[]> {
    const rows = await this.prisma.$queryRaw<{ week: Date; minutes: number }[]>`
      SELECT date_trunc('week', w."worked_on"::timestamp)::date AS week, SUM(w."minutes")::int AS minutes
      FROM "work_log" w JOIN "issue" i ON i."id" = w."issue_id"
      WHERE ${scope(range, viewer)}
      GROUP BY 1
      ORDER BY 1`

    return rows.map((row) => {
      const week = fromDay(row.week) as string

      return { key: week, minutes: row.minutes, week }
    })
  }

  /** Les saisies de la période pour l'export, au plus `TIME_EXPORT_MAX` + 1 pour que l'appelant voie le dépassement. */
  async entries(
    range: TimeRange,
    viewer: TimeViewer,
    projectKey: string,
  ): Promise<TimeExportRow[]> {
    const rows = await this.prisma.$queryRaw<ExportRow[]>`
      SELECT w."worked_on", u."display_name" AS person, i."number", i."title",
        e."number" AS epic_number, w."minutes", w."note"
      FROM "work_log" w JOIN "issue" i ON i."id" = w."issue_id" ${EPIC_JOINS}
        LEFT JOIN "issue" e ON e."id" = ${EPIC_ID}
        LEFT JOIN "user" u ON u."id" = w."user_id"
      WHERE ${scope(range, viewer)}
      ORDER BY w."worked_on", u."display_name" NULLS LAST, i."number", w."created_at"
      LIMIT ${TIME_EXPORT_MAX + 1}`

    return rows.map((row) => ({
      workedOn: fromDay(row.worked_on) as string,
      person: row.person ?? '',
      key: `${projectKey}-${String(row.number)}`,
      title: row.title,
      epic: row.epic_number === null ? '' : `${projectKey}-${String(row.epic_number)}`,
      minutes: row.minutes,
      note: row.note,
    }))
  }
}
