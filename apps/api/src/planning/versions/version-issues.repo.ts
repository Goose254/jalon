// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { VersionSummary, VersionSummaryIssue } from './version.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { loadDefinitions } from '../../fields/field-definitions.repo.js'
import { ISSUE_SELECT, toIssueView } from '../../issues/issue-record.js'
import type { IssueView } from '../../issues/issue.types.js'
import { decodeRankCursor, encodeRankCursor } from '../shared/rank-cursor.js'
import { afterRankWhere } from '../shared/ranked-issues.repo.js'
import { inProject, inVersion } from '../shared/ticket-conditions.repo.js'
import { topPerGroup } from '../shared/top-per-group.repo.js'

/** Tickets listés au plus par type dans le résumé d'une version. */
export const SUMMARY_GROUP_CAP = 200

export type VersionIssuePage = { issues: IssueView[]; total: number; nextCursor: string | null }

/** Les tickets d'une version : la liste par pages, et le résumé de livraison par type. */
@Injectable()
export class VersionIssuesRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Une page dans l'ordre du rang ; `null` quand le curseur n'est pas de cette liste. */
  async page(
    projectId: string,
    versionId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<VersionIssuePage | null> {
    const after = cursor === undefined ? undefined : decodeRankCursor(cursor)
    if (after === null) {
      return null
    }
    const where = { projectId, fixVersionId: versionId }
    const [rows, total, definitions] = await Promise.all([
      this.prisma.issue.findMany({
        where: after === undefined ? where : { ...where, AND: [afterRankWhere(after)] },
        select: ISSUE_SELECT,
        orderBy: [{ rank: 'asc' }, { number: 'asc' }],
        take: limit + 1,
      }),
      this.prisma.issue.count({ where }),
      loadDefinitions(this.prisma, projectId),
    ])
    const issues = rows.slice(0, limit).map((row) => toIssueView(row, definitions))
    const last = issues.at(-1)

    return {
      issues,
      total,
      nextCursor:
        rows.length > limit && last !== undefined
          ? encodeRankCursor({ rank: last.rank, number: last.number })
          : null,
    }
  }

  /** Les tickets de la version groupés par type, avec leur statut : un nombre fixe de requêtes. */
  async summary(projectId: string, versionId: string): Promise<VersionSummary['groups']> {
    const conditions = [inProject(projectId), inVersion(versionId)]
    const [slices, types] = await Promise.all([
      topPerGroup(this.prisma, 'type_id', conditions, [], SUMMARY_GROUP_CAP),
      this.prisma.issueType.findMany({
        where: { projectId },
        select: { id: true, name: true, icon: true, color: true, isEpic: true },
        orderBy: [{ position: 'asc' }, { name: 'asc' }],
      }),
    ])
    const ids = [...slices.values()].flatMap((slice) => slice.ids)
    const [rows, project] = await Promise.all([
      this.prisma.issue.findMany({
        where: { projectId, id: { in: ids } },
        select: {
          id: true,
          number: true,
          title: true,
          points: true,
          status: { select: { id: true, name: true, category: true } },
        },
      }),
      this.prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { key: true } }),
    ])
    const byId = new Map(
      rows.map((row): [string, VersionSummaryIssue] => [
        row.id,
        {
          id: row.id,
          key: formatIssueKey(project.key, row.number),
          number: row.number,
          title: row.title,
          points: row.points?.toNumber() ?? null,
          status: row.status,
        },
      ]),
    )

    return types.flatMap((type) => {
      const slice = slices.get(type.id)
      if (slice === undefined) {
        return []
      }
      const issues = slice.ids.flatMap((id) => byId.get(id) ?? [])

      return [
        {
          type,
          total: slice.total,
          points: slice.points,
          issues,
          beyond: slice.total - issues.length,
        },
      ]
    })
  }
}
