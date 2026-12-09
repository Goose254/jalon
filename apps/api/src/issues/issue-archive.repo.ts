// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { readIssue, readIssues } from './issue-claim.repo.js'
import type { IssueView } from './issue.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { OutboxWriter } from '../outbox/outbox-writer.repo.js'
import type { IssueEventBuilder } from '../outbox/outbox.types.js'
import {
  doneBefore,
  inProject,
  notArchived,
  TICKETS_FROM,
} from '../planning/shared/ticket-conditions.repo.js'

export type ArchiveResult =
  | { kind: 'done'; issue: IssueView }
  | {
      kind:
        | 'not_found'
        | 'stale'
        | 'already_archived'
        | 'not_archived'
        | 'not_done'
        | 'open_subtasks'
        | 'follows_parent'
    }

/** Tickets que l'archivage automatique prend par lot, et lots au plus par projet et par passage. */
export const AUTO_ARCHIVE_BATCH = 200
export const AUTO_ARCHIVE_MAX_BATCHES = 5

/** Une ligne d'historique de l'archivage : un booléen avant et après. */
const rows = (ids: readonly string[], actorId: string | null, archived: boolean) =>
  ids.map((issueId) => ({
    issueId,
    actorId,
    field: 'archived',
    before: !archived,
    after: archived,
  }))

/**
 * Archivage et restauration des tickets ; chaque écriture pose l'historique avec elle, et l'événement de chaque ticket
 * s'écrit dans l'outbox dans la même transaction.
 */
@Injectable()
export class IssueArchiveRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWriter,
  ) {}

  /**
   * Archive les tickets `ids` et leurs sous-tâches terminées, dans la transaction `tx`. Rend le nombre de tickets
   * archivés, sous-tâches comprises.
   */
  private async mark(
    tx: Prisma.TransactionClient,
    ids: readonly string[],
    actorId: string | null,
    now: Date,
  ): Promise<number> {
    const subtasks = await tx.issue.findMany({
      where: {
        parentId: { in: [...ids] },
        archivedAt: null,
        type: { isSubtask: true },
        status: { category: 'done' },
      },
      select: { id: true },
    })
    const all = [...ids, ...subtasks.map((subtask) => subtask.id)]
    const result = await tx.issue.updateMany({
      where: { id: { in: all }, archivedAt: null },
      data: { archivedAt: now, archivedById: actorId, version: { increment: 1 } },
    })
    await tx.issueChange.createMany({ data: rows(all, actorId, true) })

    return result.count
  }

  /** Archive le ticket si c'est possible : terminé, sans sous-tâche ouverte, et pas une sous-tâche rattachée à un parent. */
  async archive(
    projectId: string,
    id: string,
    actorId: string,
    version: number | undefined,
    now: Date,
    event: IssueEventBuilder,
  ): Promise<ArchiveResult> {
    return this.outbox.transaction(async (tx): Promise<ArchiveResult> => {
      const issue = await tx.issue.findFirst({
        where: { id, projectId },
        select: {
          version: true,
          archivedAt: true,
          parentId: true,
          status: { select: { category: true } },
          type: { select: { isSubtask: true } },
          children: {
            where: { type: { isSubtask: true } },
            select: { archivedAt: true, status: { select: { category: true } } },
          },
        },
      })
      if (issue === null) {
        return { kind: 'not_found' }
      }
      if (version !== undefined && version !== issue.version) {
        return { kind: 'stale' }
      }
      if (issue.archivedAt !== null) {
        return { kind: 'already_archived' }
      }
      if (issue.status.category !== 'done') {
        return { kind: 'not_done' }
      }
      if (issue.type.isSubtask && issue.parentId !== null) {
        return { kind: 'follows_parent' }
      }
      if (issue.children.some((child) => child.status.category !== 'done')) {
        return { kind: 'open_subtasks' }
      }
      await this.mark(tx, [id], actorId, now)

      return this.done(tx, id, event)
    })
  }

  /** Restaure le ticket et ses sous-tâches archivées : ils reprennent leur statut terminé, intact. */
  async restore(
    projectId: string,
    id: string,
    actorId: string,
    version: number | undefined,
    event: IssueEventBuilder,
  ): Promise<ArchiveResult> {
    return this.outbox.transaction(async (tx): Promise<ArchiveResult> => {
      const issue = await tx.issue.findFirst({
        where: { id, projectId },
        select: {
          version: true,
          archivedAt: true,
          type: { select: { isSubtask: true } },
          parent: { select: { archivedAt: true } },
        },
      })
      if (issue === null) {
        return { kind: 'not_found' }
      }
      if (version !== undefined && version !== issue.version) {
        return { kind: 'stale' }
      }
      if (issue.archivedAt === null) {
        return { kind: 'not_archived' }
      }
      if (issue.type.isSubtask && issue.parent?.archivedAt != null) {
        return { kind: 'follows_parent' }
      }
      const subtasks = await tx.issue.findMany({
        where: { parentId: id, archivedAt: { not: null }, type: { isSubtask: true } },
        select: { id: true },
      })
      const all = [id, ...subtasks.map((subtask) => subtask.id)]
      await tx.issue.updateMany({
        where: { id: { in: all } },
        data: { archivedAt: null, archivedById: null, version: { increment: 1 } },
      })
      await tx.issueChange.createMany({ data: rows(all, actorId, false) })

      return this.done(tx, id, event)
    })
  }

  /** Relit le ticket écrit et pose son événement dans l'outbox, dans la transaction `tx`. */
  private async done(
    tx: Prisma.TransactionClient,
    id: string,
    event: IssueEventBuilder,
  ): Promise<ArchiveResult> {
    const issue = await readIssue(tx, id)
    await this.outbox.write(tx, event(issue))

    return { kind: 'done', issue }
  }

  /**
   * Archive les tickets du projet terminés avant `cutoff`, `AUTO_ARCHIVE_BATCH` au plus par transaction et
   * `AUTO_ARCHIVE_MAX_BATCHES` transactions au plus. Ni un epic, ni un ticket du sprint actif, ni un ticket dont une
   * sous-tâche n'est pas terminée ; les sous-tâches suivent leur parent. `statusId` limite à une colonne. Comme à la
   * main, chaque ticket retenu a son événement, écrit dans la transaction de son lot ; ses sous-tâches n'en ont pas.
   * Rend le nombre de tickets archivés, sous-tâches comprises.
   */
  async archiveDone(
    projectId: string,
    cutoff: Date,
    actorId: string | null,
    now: Date,
    event: IssueEventBuilder,
    statusId?: string,
  ): Promise<number> {
    let total = 0
    for (let round = 0; round < AUTO_ARCHIVE_MAX_BATCHES; round += 1) {
      const count = await this.outbox.transaction(async (tx) => {
        const ids = await tx.$queryRaw<{ id: string }[]>`
          SELECT i."id" ${TICKETS_FROM}
          WHERE ${inProject(projectId)} AND ${notArchived} AND ${doneBefore(cutoff)}
            AND t."is_epic" = false AND (t."is_subtask" = false OR i."parent_id" IS NULL)
            ${statusId === undefined ? Prisma.empty : Prisma.sql`AND i."status_id" = ${statusId}::uuid`}
            AND NOT EXISTS (
              SELECT 1 FROM "issue" c
                JOIN "issue_type" ct ON ct."id" = c."type_id"
                JOIN "issue_status" cs ON cs."id" = c."status_id"
              WHERE c."parent_id" = i."id" AND ct."is_subtask" AND cs."category" <> 'done')
          ORDER BY i."id" LIMIT ${AUTO_ARCHIVE_BATCH}`

        if (ids.length === 0) {
          return 0
        }
        const batch = ids.map((row) => row.id)
        const marked = await this.mark(tx, batch, actorId, now)
        // `archivedAt` à `now` écarte un ticket qu'un autre archivage a pris entre la lecture et l'écriture.
        const archived = await readIssues(tx, projectId, { id: { in: batch }, archivedAt: now })
        for (const issue of archived) {
          await this.outbox.write(tx, event(issue))
        }

        return marked
      })
      total += count
      if (count < AUTO_ARCHIVE_BATCH) {
        break
      }
    }

    return total
  }

  /** Jours d'archivage automatique du projet, `null` quand il n'archive pas seul ; `undefined` quand il n'existe pas. */
  async autoArchiveDays(projectId: string): Promise<number | null | undefined> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { autoArchiveDays: true },
    })

    return project?.autoArchiveDays
  }

  /** Les projets actifs qui archivent seuls, avec leur durée en jours. */
  autoArchiving(): Promise<{ id: string; days: number }[]> {
    return this.prisma.project
      .findMany({
        where: { autoArchiveDays: { not: null }, archivedAt: null },
        select: { id: true, autoArchiveDays: true },
        orderBy: { id: 'asc' },
      })
      .then((projects) =>
        projects.flatMap((project) =>
          project.autoArchiveDays === null
            ? []
            : [{ id: project.id, days: project.autoArchiveDays }],
        ),
      )
  }
}
