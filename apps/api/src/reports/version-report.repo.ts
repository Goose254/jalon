// -- Imports bibliothèques --
import { REPORT_MAX_DAYS } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { daysBetween } from './engine/days.js'
import type { DayOf } from './engine/days.js'
import { clipDays, computeProgress } from './engine/progress-series.js'
import type { ProgressIssue, ValueEvent } from './engine/progress-series.js'
import { TRACKED_ISSUES_MAX, loadIssueHistory } from './history-events.repo.js'
import type { VersionReportQuery } from './reports.schemas.js'
import type { VersionReport } from './reports.types.js'
import { PrismaService } from '../database/prisma.service.js'
import { fromDay } from '../planning/shared/planning-date.js'
import { Refusal } from '../planning/shared/refusal.js'

/** Tickets restants listés au plus ; le total les compte tous. */
export const REMAINING_MAX = 100

/** Avancement d'une version dans le temps : ce qu'elle contenait, ce qui était terminé, et ce qui reste. */
@Injectable()
export class VersionReportRepo {
  constructor(private readonly prisma: PrismaService) {}

  async report(
    projectId: string,
    versionId: string,
    query: VersionReportQuery,
    now: Date,
    dayOf: DayOf,
  ): Promise<VersionReport> {
    const version = await this.prisma.version.findFirst({ where: { id: versionId, projectId } })
    if (version === null) {
      throw new Refusal('not_found')
    }
    const [current, moved, statuses] = await Promise.all([
      this.prisma.issue.findMany({
        where: { projectId, fixVersionId: version.id },
        take: TRACKED_ISSUES_MAX,
        select: { id: true },
      }),
      this.prisma.$queryRaw<{ issue_id: string }[]>`
        SELECT DISTINCT c."issue_id" FROM "issue_change" c JOIN "issue" i ON i."id" = c."issue_id"
        WHERE i."project_id" = ${projectId}::uuid AND c."field" = 'fixVersion'
          AND (c."after"->>'id' = ${version.id} OR c."before"->>'id' = ${version.id})
        LIMIT ${TRACKED_ISSUES_MAX}`,
      this.prisma.issueStatus.findMany({
        where: { projectId },
        select: { id: true, name: true, category: true },
      }),
    ])
    const ids = [
      ...new Set([...current.map((row) => row.id), ...moved.map((row) => row.issue_id)]),
    ].slice(0, TRACKED_ISSUES_MAX)
    const [issues, history] = await Promise.all([
      this.prisma.issue.findMany({
        where: { id: { in: ids }, projectId },
        select: {
          id: true,
          number: true,
          title: true,
          statusId: true,
          points: true,
          fixVersionId: true,
          project: { select: { key: true } },
        },
      }),
      loadIssueHistory(this.prisma, ids, 'fixVersion', version.id),
    ])
    const tracked: ProgressIssue[] = issues.map((issue): ProgressIssue => {
      const membership: ValueEvent<boolean>[] = history.membership.get(issue.id) ?? []
      const first = membership[0]

      return {
        id: issue.id,
        key: `${issue.project.key}-${issue.number}`,
        // Sans changement connu, le ticket est dans la version s'il l'est aujourd'hui ; sinon l'« avant » du premier dit où il était.
        initiallyIn: first === undefined ? issue.fixVersionId === version.id : first.before,
        membership,
        status: history.status.get(issue.id) ?? [],
        currentStatusId: issue.statusId,
        points: history.points.get(issue.id) ?? [],
        currentPoints: issue.points?.toNumber() ?? null,
      }
    })
    const doneIds = new Set(
      statuses.filter((status) => status.category === 'done').map((status) => status.id),
    )
    const released = version.state === 'released' && version.releasedAt !== null
    const end = released && version.releasedAt !== null ? version.releasedAt : now
    const asOf = dayOf(end.getTime() < now.getTime() ? end : now)
    const earliest = [...history.membership.values()].flat().map((event) => event.at.getTime())
    const startDay =
      fromDay(version.startDate) ??
      dayOf(new Date(earliest.length === 0 ? version.createdAt.getTime() : Math.min(...earliest)))
    const { from, clipped } = clipDays(
      daysBetween(startDay, asOf) < 0 ? asOf : startDay,
      asOf,
      REPORT_MAX_DAYS,
    )
    const series = computeProgress({
      issues: tracked,
      metric: query.metric,
      doneStatusIds: doneIds,
      origin: new Date(0),
      ignoreRemovalsFrom: null,
      from,
      to: asOf,
      asOf,
      idealEnd: null,
      dayOf,
    })
    const statusName = new Map(statuses.map((status) => [status.id, status.name]))
    const open = issues
      .filter((issue) => issue.fixVersionId === version.id && !doneIds.has(issue.statusId))
      .sort((a, b) => a.number - b.number)

    return {
      version: {
        id: version.id,
        name: version.name,
        state: version.state,
        startDate: fromDay(version.startDate),
        releaseDate: fromDay(version.releaseDate),
      },
      metric: query.metric,
      from,
      to: asOf,
      clipped,
      days: series.days,
      changes: series.changes,
      remaining: open.slice(0, REMAINING_MAX).map((issue) => ({
        key: `${issue.project.key}-${issue.number}`,
        number: issue.number,
        title: issue.title,
        status: statusName.get(issue.statusId) ?? '',
        points: issue.points?.toNumber() ?? null,
      })),
      remainingTotal: open.length,
      truncated: history.truncated || moved.length >= TRACKED_ISSUES_MAX,
    }
  }
}
