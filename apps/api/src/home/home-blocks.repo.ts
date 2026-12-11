// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { HomeIssue, HomePage, HomeSprint, HomeWatched } from './home.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'
import { readablePage } from '../pages/page-sql.repo.js'
import type { ReadableScope } from '../pages/page-sql.repo.js'

/** Lignes servies au plus par bloc de l'accueil. */
export const HOME_ASSIGNED_MAX = 50
export const HOME_WATCHED_MAX = 10
export const HOME_SPRINTS_MAX = 12
export const HOME_PAGES_MAX = 8
export const HOME_DUE_MAX = 8

type IssueRow = {
  id: string
  number: number
  title: string
  priority: string
  due_date: Date | null
  overdue: boolean
  total: number
  project_id: string
  project_key: string
  project_name: string
  status_id: string
  status_name: string
  status_category: IssueStatusCategory
}

type WatchedRow = Omit<IssueRow, 'priority' | 'due_date' | 'overdue'> & {
  changed_at: Date
  field: string
  actor_id: string | null
  actor_name: string | null
}

type SprintRow = {
  id: string
  name: string
  start_date: Date | null
  end_date: Date | null
  project_id: string
  project_key: string
  project_name: string
  issues: number
  points: number
  done_issues: number
  done_points: number
}

type PageRow = {
  id: string
  title: string
  space_id: string
  space_key: string
  space_name: string
  updated_at: Date
}

const day = (value: Date | null): string | null =>
  value === null ? null : value.toISOString().slice(0, 10)

const toHomeIssue = (row: IssueRow): HomeIssue => ({
  id: row.id,
  key: `${row.project_key}-${row.number}`,
  number: row.number,
  title: row.title,
  priority: row.priority,
  status: { id: row.status_id, name: row.status_name, category: row.status_category },
  dueDate: day(row.due_date),
  overdue: row.overdue,
  projectId: row.project_id,
  projectKey: row.project_key,
  projectName: row.project_name,
})

/**
 * Les blocs de l'accueil qui se lisent en base : chacun est une seule requête, limitée aux projets (ou aux espaces)
 * que la personne lit au moment de la lecture, quel que soit le nombre de projets ou de tickets.
 */
@Injectable()
export class HomeBlocksRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Tickets assignés et non terminés, en retard d'abord, puis par échéance, puis les plus récemment modifiés. */
  async assigned(
    userId: string,
    projectIds: readonly string[],
    today: string,
  ): Promise<{ total: number; issues: HomeIssue[] }> {
    const rows = await this.prisma.$queryRaw<IssueRow[]>`
      SELECT i."id", i."number", i."title", i."priority"::text AS priority, i."due_date",
        COALESCE(i."due_date" < ${today}::date, false) AS overdue, COUNT(*) OVER ()::int AS total,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        s."id" AS status_id, s."name" AS status_name, s."category" AS status_category
      FROM "issue" i JOIN "project" p ON p."id" = i."project_id" JOIN "issue_status" s ON s."id" = i."status_id"
      WHERE i."assignee_id" = ${userId}::uuid AND i."project_id" = ANY(${[...projectIds]}::uuid[])
        AND s."category" <> 'done'
      ORDER BY overdue DESC, i."due_date" ASC NULLS LAST, i."updated_at" DESC, i."id"
      LIMIT ${HOME_ASSIGNED_MAX}`

    return { total: rows[0]?.total ?? 0, issues: rows.map(toHomeIssue) }
  }

  /**
   * Tickets assignés, non terminés et non archivés dont l'échéance tombe au plus tard `until` : les retards d'abord,
   * puis par échéance. Mêmes tickets que « Mes tickets » filtrée sur `dueBefore=until`.
   */
  async due(
    userId: string,
    projectIds: readonly string[],
    today: string,
    until: string,
  ): Promise<{ total: number; issues: HomeIssue[] }> {
    const rows = await this.prisma.$queryRaw<IssueRow[]>`
      SELECT i."id", i."number", i."title", i."priority"::text AS priority, i."due_date",
        i."due_date" < ${today}::date AS overdue, COUNT(*) OVER ()::int AS total,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        s."id" AS status_id, s."name" AS status_name, s."category" AS status_category
      FROM "issue" i JOIN "project" p ON p."id" = i."project_id" JOIN "issue_status" s ON s."id" = i."status_id"
      WHERE i."assignee_id" = ${userId}::uuid AND i."project_id" = ANY(${[...projectIds]}::uuid[])
        AND s."category" <> 'done' AND i."archived_at" IS NULL AND i."due_date" <= ${until}::date
      ORDER BY i."due_date" ASC, i."id"
      LIMIT ${HOME_DUE_MAX}`

    return { total: rows[0]?.total ?? 0, issues: rows.map(toHomeIssue) }
  }

  /** Tickets suivis dont un changement (autre que la création ou une saisie de temps), d'un autre que la personne, date d'après `since`, le plus récent d'abord. */
  async watched(
    userId: string,
    projectIds: readonly string[],
    since: Date,
  ): Promise<{ total: number; issues: HomeWatched[] }> {
    const rows = await this.prisma.$queryRaw<WatchedRow[]>`
      SELECT i."id", i."number", i."title", COUNT(*) OVER ()::int AS total,
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        s."id" AS status_id, s."name" AS status_name, s."category" AS status_category,
        ch."created_at" AS changed_at, ch."field", ch."actor_id", u."display_name" AS actor_name
      FROM "issue_watcher" w
        JOIN "issue" i ON i."id" = w."issue_id"
        JOIN "project" p ON p."id" = i."project_id"
        JOIN "issue_status" s ON s."id" = i."status_id"
        JOIN LATERAL (
          SELECT c."created_at", c."field", c."actor_id" FROM "issue_change" c
          WHERE c."issue_id" = i."id" AND c."created_at" > ${since} AND c."field" NOT IN ('created', 'timeLog')
            AND c."actor_id" IS DISTINCT FROM ${userId}::uuid
          ORDER BY c."created_at" DESC, c."id" DESC LIMIT 1) ch ON true
        LEFT JOIN "user" u ON u."id" = ch."actor_id"
      WHERE w."user_id" = ${userId}::uuid AND i."project_id" = ANY(${[...projectIds]}::uuid[])
      ORDER BY ch."created_at" DESC, i."id"
      LIMIT ${HOME_WATCHED_MAX}`

    const actorIds = [
      ...new Set(rows.flatMap((row) => (row.actor_id === null ? [] : [row.actor_id]))),
    ]
    const actors = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: USER_REF_SELECT,
        })
      ).map((user) => [user.id, toUserRef(user)]),
    )

    return {
      total: rows[0]?.total ?? 0,
      issues: rows.map((row) => ({
        id: row.id,
        key: `${row.project_key}-${row.number}`,
        number: row.number,
        title: row.title,
        status: { id: row.status_id, name: row.status_name, category: row.status_category },
        changedAt: row.changed_at.toISOString(),
        changedBy:
          row.actor_id === null
            ? null
            : {
                id: row.actor_id,
                displayName: row.actor_name ?? '',
                avatar: actors.get(row.actor_id)?.avatar ?? { kind: 'initials' },
              },
        field: row.field,
        projectId: row.project_id,
        projectKey: row.project_key,
        projectName: row.project_name,
      })),
    }
  }

  /** Les sprints actifs des projets lus, avec leurs totaux de tickets et de points. */
  async activeSprints(projectIds: readonly string[]): Promise<HomeSprint[]> {
    const rows = await this.prisma.$queryRaw<SprintRow[]>`
      SELECT sp."id", sp."name", sp."start_date", sp."end_date",
        p."id" AS project_id, p."key" AS project_key, p."name" AS project_name,
        COUNT(i."id")::int AS issues, COALESCE(SUM(i."points"), 0)::float8 AS points,
        COUNT(i."id") FILTER (WHERE s."category" = 'done')::int AS done_issues,
        COALESCE(SUM(i."points") FILTER (WHERE s."category" = 'done'), 0)::float8 AS done_points
      FROM "sprint" sp
        JOIN "project" p ON p."id" = sp."project_id"
        LEFT JOIN "issue" i ON i."sprint_id" = sp."id"
        LEFT JOIN "issue_status" s ON s."id" = i."status_id"
      WHERE sp."state" = 'active' AND sp."project_id" = ANY(${[...projectIds]}::uuid[])
      GROUP BY sp."id", p."id"
      ORDER BY p."key", sp."id"
      LIMIT ${HOME_SPRINTS_MAX}`

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      startDate: day(row.start_date),
      endDate: day(row.end_date),
      projectId: row.project_id,
      projectKey: row.project_key,
      projectName: row.project_name,
      totals: {
        issues: row.issues,
        points: row.points,
        doneIssues: row.done_issues,
        donePoints: row.done_points,
      },
    }))
  }

  /** Les pages lisibles que la personne a modifiées en dernier, les plus récentes d'abord. */
  async editedPages(userId: string, scope: ReadableScope): Promise<HomePage[]> {
    const rows = await this.prisma.$queryRaw<PageRow[]>`
      SELECT pg."id", pg."title", sp."id" AS space_id, sp."key" AS space_key, sp."name" AS space_name,
        pg."updated_at"
      FROM "page" pg JOIN "space" sp ON sp."id" = pg."space_id"
      WHERE pg."last_editor_id" = ${userId}::uuid AND pg."kind" = 'page' AND ${readablePage('pg', scope, userId)}
      ORDER BY pg."updated_at" DESC, pg."id"
      LIMIT ${HOME_PAGES_MAX}`

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      spaceId: row.space_id,
      spaceKey: row.space_key,
      spaceName: row.space_name,
      updatedAt: row.updated_at.toISOString(),
    }))
  }

  /** Le projet d'un ticket, ou `null` quand il n'existe pas (identifiant mal formé compris). */
  async issueProject(issueId: string): Promise<string | null> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(issueId)) {
      return null
    }
    const issue = await this.prisma.issue.findUnique({
      where: { id: issueId },
      select: { projectId: true },
    })

    return issue?.projectId ?? null
  }
}
