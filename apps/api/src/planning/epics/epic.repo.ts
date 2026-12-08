// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { EpicPage, EpicProgress, EpicView } from './epic.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../../identity/user-ref.js'
import { dateOnly, toEpicColor } from '../../issues/issue-record.js'

/** Epics servis au plus par lecture ; le reste est compté. */
export const EPICS_MAX = 200

type ProgressRow = {
  parent_id: string
  total: number
  todo: number
  in_progress: number
  done: number
  points: number
  done_points: number
}

const NO_PROGRESS: EpicProgress = {
  total: 0,
  todo: 0,
  inProgress: 0,
  done: 0,
  points: { total: 0, done: 0 },
}

/**
 * Epics du projet avec l'avancement de leurs enfants : un nombre fixe de requêtes, les sommes faites par la base. Les
 * points d'un enfant sont les siens ; sans points, ceux de ses sous-tâches s'y substituent (jamais les deux).
 */
@Injectable()
export class EpicRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<EpicPage> {
    const where = { projectId, type: { isEpic: true } }
    const [rows, total, project] = await Promise.all([
      this.prisma.issue.findMany({
        where,
        select: {
          id: true,
          number: true,
          title: true,
          epicColor: true,
          version: true,
          startDate: true,
          dueDate: true,
          status: { select: { id: true, name: true, category: true } },
          assignee: { select: USER_REF_SELECT },
        },
        orderBy: [{ rank: 'asc' }, { number: 'asc' }],
        take: EPICS_MAX,
      }),
      this.prisma.issue.count({ where }),
      this.prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { key: true } }),
    ])
    const ids = rows.map((row) => row.id)
    const progress = await this.prisma.$queryRaw<ProgressRow[]>`
      SELECT i."parent_id", COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE s."category" = 'todo')::int AS todo,
             COUNT(*) FILTER (WHERE s."category" = 'in_progress')::int AS in_progress,
             COUNT(*) FILTER (WHERE s."category" = 'done')::int AS done,
             COALESCE(SUM(COALESCE(i."points", sub."points")), 0)::float8 AS points,
             COALESCE(SUM(CASE WHEN s."category" = 'done' THEN COALESCE(i."points", sub."points")
                               WHEN i."points" IS NULL THEN sub."done_points" END), 0)::float8 AS done_points
      FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
      LEFT JOIN LATERAL (
        SELECT SUM(c."points") AS "points",
               SUM(c."points") FILTER (WHERE cs."category" = 'done') AS "done_points"
        FROM "issue" c
          JOIN "issue_status" cs ON cs."id" = c."status_id"
          JOIN "issue_type" ct ON ct."id" = c."type_id"
        WHERE c."parent_id" = i."id" AND ct."is_subtask"
      ) sub ON true
      WHERE i."project_id" = ${projectId}::uuid AND i."parent_id" = ANY(${ids}::uuid[])
      GROUP BY i."parent_id"`
    const byEpic = new Map(
      progress.map((row): [string, EpicProgress] => [
        row.parent_id,
        {
          total: row.total,
          todo: row.todo,
          inProgress: row.in_progress,
          done: row.done,
          points: { total: row.points, done: row.done_points },
        },
      ]),
    )
    const epics = rows.map((row): EpicView => ({
      id: row.id,
      key: formatIssueKey(project.key, row.number),
      number: row.number,
      title: row.title,
      epicColor: toEpicColor(row.epicColor),
      version: row.version,
      status: row.status,
      assignee:
        row.assignee === null
          ? null
          : {
              id: row.assignee.id,
              displayName: row.assignee.displayName,
              avatar: toUserRef(row.assignee).avatar,
            },
      startDate: row.startDate === null ? null : dateOnly(row.startDate),
      dueDate: row.dueDate === null ? null : dateOnly(row.dueDate),
      progress: byEpic.get(row.id) ?? NO_PROGRESS,
    }))

    return { epics, total, beyond: total - epics.length }
  }
}
