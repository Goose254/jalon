// -- Imports bibliothèques --
import { TIME_LOG_FIELD } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { readChangeOrigin } from './issue-data.repo.js'
import { filterWhere } from './issue-filter.repo.js'
import { afterCursor, orderOf } from './issue-order.repo.js'
import { ISSUE_SELECT, toIssueView } from './issue-record.js'
import type { IssueChangeView, IssuePreview, IssueView, ListQuery } from './issue.types.js'
import type { AuditCursor } from '../audit/audit.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { loadDefinitions } from '../fields/field-definitions.repo.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'

const PREVIEW_SELECT = {
  id: true,
  number: true,
  title: true,
  projectId: true,
  project: { select: { key: true } },
  status: { select: { id: true, name: true, category: true } },
} as const

/**
 * Les conditions d'une page de liste : les projets, le filtre et la position du curseur. Le calendrier y ajoute sa
 * période, pour lire exactement les tickets que la liste servirait.
 */
export const whereOf = (
  projectIds: readonly string[],
  query: ListQuery,
): Prisma.IssueWhereInput => ({
  projectId: projectIds.length === 1 ? (projectIds[0] as string) : { in: [...projectIds] },
  AND: [
    ...filterWhere(query.filter, query.custom, query.userId),
    ...(query.after === undefined ? [] : [afterCursor(query.sort, query.order, query.after)]),
  ],
})

/** Les projets d'une liste sur tous les projets : `readable`, ou ceux de `requested` qui y figurent. */
export const projectsAcross = (
  readable: readonly string[],
  requested: readonly string[] | undefined,
): string[] => {
  const allowed = new Set(readable)

  return requested === undefined
    ? [...allowed]
    : [...new Set(requested)].filter((id) => allowed.has(id))
}

/** Lectures des tickets : toute requête est bornée par le projet. */
@Injectable()
export class IssueRepo {
  constructor(private readonly prisma: PrismaService) {}

  async findByNumber(projectId: string, number: number): Promise<IssueView | null> {
    const row = await this.prisma.issue.findUnique({
      where: { projectId_number: { projectId, number } },
      select: ISSUE_SELECT,
    })

    return row === null ? null : toIssueView(row, await loadDefinitions(this.prisma, projectId))
  }

  async findById(projectId: string, id: string): Promise<IssueView | null> {
    const row = await this.prisma.issue.findFirst({
      where: { id, projectId },
      select: ISSUE_SELECT,
    })

    return row === null ? null : toIssueView(row, await loadDefinitions(this.prisma, projectId))
  }

  /** Ceux des tickets `ids` qui sont dans le projet, dans un ordre quelconque ; les autres sont absents. */
  async findByIds(projectId: string, ids: readonly string[]): Promise<IssueView[]> {
    const rows = await this.prisma.issue.findMany({
      where: { projectId, id: { in: [...ids] } },
      select: ISSUE_SELECT,
    })
    const definitions = await loadDefinitions(this.prisma, projectId)

    return rows.map((row) => toIssueView(row, definitions))
  }

  /** Combien de tickets du projet satisfont la requête (sans page ni curseur). */
  count(projectId: string, query: ListQuery): Promise<number> {
    return this.prisma.issue.count({
      where: { projectId, AND: filterWhere(query.filter, query.custom, query.userId) },
    })
  }

  /**
   * Les tickets d'un projet dans l'ordre demandé, `limit` lignes au plus : à la charge de l'appelant d'en demander une
   * de plus pour savoir s'il en reste.
   */
  list(projectId: string, query: ListQuery): Promise<IssueView[]> {
    return this.page([projectId], query)
  }

  /**
   * Comme `list` sur plusieurs projets, bornée ici à `readable` : un projet de `requested` qui n'y figure pas est
   * ignoré, sans rien dire de lui.
   */
  listAcross(
    readable: readonly string[],
    requested: readonly string[] | undefined,
    query: ListQuery,
  ): Promise<IssueView[]> {
    return this.page(projectsAcross(readable, requested), query)
  }

  /**
   * Le nombre de tickets que la liste de `projectIds` sert pour la requête, et ses `query.limit` premiers sous une forme
   * brève : mêmes conditions et même ordre que `list` et `listAcross`.
   */
  async preview(
    projectIds: readonly string[],
    query: ListQuery,
  ): Promise<{ total: number; issues: IssuePreview[] }> {
    if (projectIds.length === 0) {
      return { total: 0, issues: [] }
    }
    const where = whereOf(projectIds, query)
    const [total, rows] = await Promise.all([
      this.prisma.issue.count({ where }),
      this.prisma.issue.findMany({
        where,
        select: PREVIEW_SELECT,
        orderBy: orderOf(query.sort, query.order),
        take: query.limit,
      }),
    ])

    return {
      total,
      issues: rows.map((row) => ({
        id: row.id,
        key: `${row.project.key}-${row.number}`,
        number: row.number,
        title: row.title,
        projectId: row.projectId,
        status: row.status,
      })),
    }
  }

  private async page(projectIds: readonly string[], query: ListQuery): Promise<IssueView[]> {
    if (projectIds.length === 0) {
      return []
    }
    const rows = await this.prisma.issue.findMany({
      where: whereOf(projectIds, query),
      select: ISSUE_SELECT,
      orderBy: orderOf(query.sort, query.order),
      take: query.limit,
    })
    const definitions = new Map(
      await Promise.all(
        [...new Set(rows.map((row) => row.projectId))].map(
          async (id) => [id, await loadDefinitions(this.prisma, id)] as const,
        ),
      ),
    )

    return rows.map((row) => toIssueView(row, definitions.get(row.projectId) ?? []))
  }

  /**
   * Changements d'un ticket du plus ancien au plus récent, à partir du curseur ; l'auteur est résolu à la lecture. Une
   * saisie de temps ne nomme son auteur qu'à lui-même et à qui voit le temps de tous (`viewer.seesAllTime`).
   */
  async history(
    issueId: string,
    after: AuditCursor | undefined,
    limit: number,
    viewer: { userId: string; seesAllTime: boolean },
  ): Promise<IssueChangeView[]> {
    const rows = await this.prisma.issueChange.findMany({
      where:
        after === undefined
          ? { issueId }
          : {
              issueId,
              OR: [
                { createdAt: { gt: after.createdAt } },
                { createdAt: after.createdAt, id: { gt: after.id } },
              ],
            },
      select: {
        id: true,
        field: true,
        before: true,
        after: true,
        origin: true,
        createdAt: true,
        actor: { select: USER_REF_SELECT },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    })

    return rows.map((row) => {
      const origin = readChangeOrigin(row.origin)

      return {
        id: row.id,
        field: row.field,
        before: (row.before ?? null) as IssueChangeView['before'],
        after: (row.after ?? null) as IssueChangeView['after'],
        actor:
          row.field === TIME_LOG_FIELD && !viewer.seesAllTime && row.actor?.id !== viewer.userId
            ? null
            : toUserRefOrNull(row.actor),
        ...(origin === undefined ? {} : { origin }),
        createdAt: row.createdAt,
      }
    })
  }

  /** Toutes les sous-tâches du ticket, dans l'ordre des numéros. */
  async subtasks(projectId: string, parentId: string): Promise<IssueView[]> {
    const rows = await this.prisma.issue.findMany({
      where: { projectId, parentId, type: { isSubtask: true } },
      select: ISSUE_SELECT,
      orderBy: { number: 'asc' },
    })
    const definitions = await loadDefinitions(this.prisma, projectId)

    return rows.map((row) => toIssueView(row, definitions))
  }

  /** Les sous-tâches du ticket dont le statut n'est pas terminé, dans l'ordre des numéros. */
  async openSubtasks(projectId: string, parentId: string): Promise<IssueView[]> {
    const rows = await this.prisma.issue.findMany({
      where: {
        projectId,
        parentId,
        type: { isSubtask: true },
        status: { category: { not: 'done' } },
      },
      select: ISSUE_SELECT,
      orderBy: { number: 'asc' },
    })
    const definitions = await loadDefinitions(this.prisma, projectId)

    return rows.map((row) => toIssueView(row, definitions))
  }

  /** Les comptes qui observent l'un au moins de ces tickets. */
  async watcherIdsOf(issueIds: readonly string[]): Promise<string[]> {
    const rows = await this.prisma.issueWatcher.findMany({
      where: { issueId: { in: [...issueIds] } },
      select: { userId: true },
      distinct: ['userId'],
    })

    return rows.map((row) => row.userId)
  }

  /** Ceux des tickets `issueIds` que le compte observe. */
  async watchedAmong(userId: string, issueIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.issueWatcher.findMany({
      where: { userId, issueId: { in: [...issueIds] } },
      select: { issueId: true },
    })

    return new Set(rows.map((row) => row.issueId))
  }
}
