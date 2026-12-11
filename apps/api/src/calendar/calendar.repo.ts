// -- Imports bibliothèques --
import { CALENDAR_ISSUE_MAX, CALENDAR_UNDATED_MAX } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  CalendarIssue,
  CalendarRange,
  CalendarSlice,
  CalendarSprint,
  CalendarVersion,
} from './calendar.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { mayEdit } from '../issues/issue-access.js'
import { orderOf } from '../issues/issue-order.repo.js'
import { dateOnly, toEpicColor } from '../issues/issue-record.js'
import { whereOf } from '../issues/issue.repo.js'
import type { ListQuery } from '../issues/issue.types.js'

const CALENDAR_SELECT = {
  id: true,
  number: true,
  title: true,
  projectId: true,
  dueDate: true,
  startDate: true,
  epicColor: true,
  version: true,
  reporterId: true,
  assigneeId: true,
  project: { select: { key: true } },
  type: {
    select: { id: true, name: true, icon: true, color: true, isEpic: true, isSubtask: true },
  },
  status: { select: { id: true, name: true, category: true } },
  parent: { select: { epicColor: true } },
} as const

type CalendarRow = Prisma.IssueGetPayload<{ select: typeof CALENDAR_SELECT }>

/** Les clés de l'appelant par projet : `editable` se décide ticket par ticket avec elles. */
export type KeysByProject = ReadonlyMap<string, ReadonlySet<PermissionKey>>

const startOfDay = (date: string): Date => new Date(`${date}T00:00:00.000Z`)

/**
 * Les tickets que la période touche : l'échéance y tombe, ou le ticket a un début et sa période (du début à
 * l'échéance) la chevauche. Les colonnes sont des dates sans fuseau : la comparaison se fait jour pour jour.
 */
const rangeWhere = (range: CalendarRange): Prisma.IssueWhereInput => ({
  OR: [
    { dueDate: { gte: startOfDay(range.from), lte: startOfDay(range.to) } },
    {
      startDate: { not: null, lte: startOfDay(range.to) },
      dueDate: { gte: startOfDay(range.from) },
    },
  ],
})

const toCalendarIssue = (row: CalendarRow, userId: string, keys: KeysByProject): CalendarIssue => ({
  id: row.id,
  key: `${row.project.key}-${row.number}`,
  number: row.number,
  projectId: row.projectId,
  title: row.title,
  type: row.type,
  status: row.status,
  dueDate: row.dueDate === null ? null : dateOnly(row.dueDate),
  startDate: row.startDate === null ? null : dateOnly(row.startDate),
  epicColor: toEpicColor(row.type.isEpic ? row.epicColor : (row.parent?.epicColor ?? null)),
  version: row.version,
  editable: mayEdit(keys.get(row.projectId) ?? new Set(), userId, {
    reporter: row.reporterId === null ? null : { id: row.reporterId },
    assignee: row.assigneeId === null ? null : { id: row.assigneeId },
  }),
})

/**
 * Lectures du calendrier. Les tickets passent par les conditions de la liste (`whereOf`) : mêmes projets, même
 * filtre, archivés exclus ; le calendrier n'y ajoute que sa période. Les sprints et les versions sont bornés au projet.
 */
@Injectable()
export class CalendarRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les tickets de `projectIds` que la période touche, par échéance, au plus `CALENDAR_ISSUE_MAX`, et leur total. */
  async inRange(
    projectIds: readonly string[],
    query: ListQuery,
    range: CalendarRange,
    keys: KeysByProject,
  ): Promise<CalendarSlice> {
    if (projectIds.length === 0) {
      return { total: 0, issues: [] }
    }
    const where: Prisma.IssueWhereInput = { AND: [whereOf(projectIds, query), rangeWhere(range)] }

    return this.slice(where, orderOf('dueDate', 'asc'), CALENDAR_ISSUE_MAX, query.userId, keys)
  }

  /** Les tickets non terminés de `projectIds` sans échéance, les plus récents d'abord, au plus `CALENDAR_UNDATED_MAX`. */
  async undated(
    projectIds: readonly string[],
    query: ListQuery,
    keys: KeysByProject,
  ): Promise<CalendarSlice> {
    if (projectIds.length === 0) {
      return { total: 0, issues: [] }
    }
    const where: Prisma.IssueWhereInput = {
      AND: [whereOf(projectIds, query), { dueDate: null, status: { category: { not: 'done' } } }],
    }

    return this.slice(where, orderOf('created', 'desc'), CALENDAR_UNDATED_MAX, query.userId, keys)
  }

  /** Les sprints du projet dont les deux dates existent et dont la durée chevauche la période. */
  async sprints(projectId: string, range: CalendarRange): Promise<CalendarSprint[]> {
    const rows = await this.prisma.sprint.findMany({
      where: {
        projectId,
        startDate: { not: null, lte: startOfDay(range.to) },
        endDate: { not: null, gte: startOfDay(range.from) },
      },
      select: { id: true, name: true, state: true, startDate: true, endDate: true },
      orderBy: [{ startDate: 'asc' }, { position: 'asc' }],
    })

    return rows.flatMap((row) =>
      row.startDate === null || row.endDate === null
        ? []
        : [
            {
              id: row.id,
              name: row.name,
              state: row.state,
              startDate: dateOnly(row.startDate),
              endDate: dateOnly(row.endDate),
            },
          ],
    )
  }

  /** Les versions non archivées du projet dont la date de sortie tombe dans la période. */
  async versions(projectId: string, range: CalendarRange): Promise<CalendarVersion[]> {
    const rows = await this.prisma.version.findMany({
      where: {
        projectId,
        state: { not: 'archived' },
        releaseDate: { gte: startOfDay(range.from), lte: startOfDay(range.to) },
      },
      select: { id: true, name: true, state: true, releaseDate: true },
      orderBy: [{ releaseDate: 'asc' }, { nameKey: 'asc' }],
    })

    return rows.flatMap((row) =>
      row.releaseDate === null
        ? []
        : [
            {
              id: row.id,
              name: row.name,
              state: row.state,
              releaseDate: dateOnly(row.releaseDate),
            },
          ],
    )
  }

  private async slice(
    where: Prisma.IssueWhereInput,
    orderBy: Prisma.IssueOrderByWithRelationInput[],
    take: number,
    userId: string,
    keys: KeysByProject,
  ): Promise<CalendarSlice> {
    const [total, rows] = await Promise.all([
      this.prisma.issue.count({ where }),
      this.prisma.issue.findMany({ where, select: CALENDAR_SELECT, orderBy, take }),
    ])

    return { total, issues: rows.map((row) => toCalendarIssue(row, userId, keys)) }
  }
}
