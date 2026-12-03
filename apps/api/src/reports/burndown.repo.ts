// -- Imports bibliothèques --
import { REPORT_MAX_DAYS } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { DayOf } from './engine/days.js'
import { clipDays, computeProgress } from './engine/progress-series.js'
import type { ProgressIssue } from './engine/progress-series.js'
import { TRACKED_ISSUES_MAX, loadIssueHistory } from './history-events.repo.js'
import type { BurndownQuery } from './reports.schemas.js'
import type { BurndownReport } from './reports.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { fromDay } from '../planning/shared/planning-date.js'
import { Refusal } from '../planning/shared/refusal.js'

/** Fenêtre, avant la clôture, où le départ d'un ticket est le report des tickets non terminés et non une sortie du sprint. */
const CLOSING_WINDOW_MS = 60_000

/** Statut fictif des tickets supprimés depuis, que la photo de départ garde ; il compte comme terminé quand le ticket l'était. */
const DELETED_DONE = '__deleted_done__'
const DELETED_OPEN = '__deleted_open__'

/** Burndown d'un sprint démarré, lu dans la photo de départ et l'historique des tickets. */
@Injectable()
export class BurndownRepo {
  constructor(private readonly prisma: PrismaService) {}

  async report(
    projectId: string,
    query: BurndownQuery,
    now: Date,
    dayOf: DayOf,
  ): Promise<BurndownReport> {
    const sprint = await this.prisma.sprint.findFirst({
      where:
        query.sprintId === undefined
          ? { projectId, state: 'active' }
          : { projectId, id: query.sprintId },
    })
    if (sprint === null) {
      throw new Refusal('not_found')
    }
    if (sprint.startedAt === null) {
      throw new Refusal('sprint_not_started')
    }
    const startedAt = sprint.startedAt
    const [snapshot, moved, statuses] = await Promise.all([
      this.prisma.sprintIssueSnapshot.findMany({
        where: { sprintId: sprint.id, phase: 'start' },
        select: { issueId: true, issueKey: true, points: true, done: true },
      }),
      this.prisma.$queryRaw<{ issue_id: string }[]>`
        SELECT DISTINCT c."issue_id" FROM "issue_change" c JOIN "issue" i ON i."id" = c."issue_id"
        WHERE i."project_id" = ${projectId}::uuid AND c."field" = 'sprint' AND c."created_at" >= ${startedAt}
          AND (c."after"->>'id' = ${sprint.id} OR c."before"->>'id' = ${sprint.id})
        LIMIT ${TRACKED_ISSUES_MAX}`,
      this.prisma.issueStatus.findMany({
        where: { projectId },
        select: { id: true, category: true },
      }),
    ])
    const committedIds = new Set(
      snapshot.flatMap((row) => (row.issueId === null ? [] : [row.issueId])),
    )
    const ids = [...new Set([...committedIds, ...moved.map((row) => row.issue_id)])].slice(
      0,
      TRACKED_ISSUES_MAX,
    )
    const [issues, history] = await Promise.all([
      this.prisma.issue.findMany({
        where: { id: { in: ids }, projectId },
        select: {
          id: true,
          number: true,
          statusId: true,
          points: true,
          project: { select: { key: true } },
        },
      }),
      loadIssueHistory(this.prisma, ids, 'sprint', sprint.id),
    ])
    const tracked: ProgressIssue[] = [
      ...issues.map((issue): ProgressIssue => ({
        id: issue.id,
        key: `${issue.project.key}-${issue.number}`,
        initiallyIn: committedIds.has(issue.id),
        membership: history.membership.get(issue.id) ?? [],
        status: history.status.get(issue.id) ?? [],
        currentStatusId: issue.statusId,
        points: history.points.get(issue.id) ?? [],
        currentPoints: issue.points?.toNumber() ?? null,
      })),
      ...snapshot
        .filter((row) => row.issueId === null)
        .map((row): ProgressIssue => ({
          id: `deleted:${row.issueKey}`,
          key: row.issueKey,
          initiallyIn: true,
          membership: [],
          status: [],
          currentStatusId: row.done ? DELETED_DONE : DELETED_OPEN,
          points: [],
          currentPoints: row.points?.toNumber() ?? null,
        })),
    ]
    const end = sprint.completedAt ?? now
    const asOf = dayOf(end.getTime() < now.getTime() ? end : now)
    const startDay = dayOf(startedAt)
    const endDate = fromDay(sprint.endDate)
    const last = endDate !== null && endDate > asOf ? endDate : asOf
    const { from } = clipDays(startDay, last, REPORT_MAX_DAYS)
    const series = computeProgress({
      issues: tracked,
      metric: query.metric,
      doneStatusIds: new Set([
        DELETED_DONE,
        ...statuses.filter((status) => status.category === 'done').map((status) => status.id),
      ]),
      origin: startedAt,
      ignoreRemovalsFrom:
        sprint.completedAt === null
          ? null
          : new Date(sprint.completedAt.getTime() - CLOSING_WINDOW_MS),
      from,
      to: last,
      asOf,
      idealEnd: endDate ?? last,
      dayOf,
    })

    return {
      sprint: {
        id: sprint.id,
        name: sprint.name,
        state: sprint.state,
        startDate: fromDay(sprint.startDate),
        endDate,
      },
      metric: query.metric,
      committed: series.committed,
      days: series.days,
      changes: series.changes,
      truncated: history.truncated || moved.length >= TRACKED_ISSUES_MAX,
    }
  }
}
