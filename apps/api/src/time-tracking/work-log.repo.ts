// -- Imports bibliothèques --
import { TIME_ESTIMATE_FIELD, TIME_LOG_FIELD } from '@jalon/shared'
import type { TimeLogAction } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { NewWorkLog, WorkLogChange } from './time.schemas.js'
import type { TimeSums, TimeTicket, TimeViewer, WorkLogRecord } from './time.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'
import { toDate } from '../issues/issue-data.repo.js'
import { fromDay } from '../planning/shared/planning-date.js'

const LOG_SELECT = {
  id: true,
  userId: true,
  workedOn: true,
  minutes: true,
  note: true,
  createdAt: true,
  updatedAt: true,
  user: { select: USER_REF_SELECT },
} as const

type LogRow = Prisma.WorkLogGetPayload<{ select: typeof LOG_SELECT }>

const toRecord = (row: LogRow): WorkLogRecord => ({
  id: row.id,
  author: toUserRefOrNull(row.user),
  workedOn: fromDay(row.workedOn) as string,
  minutes: row.minutes,
  note: row.note,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

/** Une saisie et son auteur, de quoi décider si l'appelant la change. */
export type StoredLog = { id: string; userId: string | null; workedOn: string }

/**
 * Saisies de temps d'un ticket et son estimation. La liste des saisies applique elle-même la règle de confidentialité :
 * sans `seesAll`, seules celles de l'appelant sortent d'ici. Chaque écriture ajoute sa ligne d'historique au ticket,
 * qui ne porte que le geste : ni durée ni note.
 */
@Injectable()
export class WorkLogRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Le ticket `number` du projet, avec l'état du suivi du temps du projet ; `null` quand il n'existe pas. */
  async ticket(projectId: string, number: number): Promise<TimeTicket | null> {
    const row = await this.prisma.issue.findUnique({
      where: { projectId_number: { projectId, number } },
      select: {
        id: true,
        reporterId: true,
        assigneeId: true,
        archivedAt: true,
        timeEstimateMinutes: true,
        project: { select: { timeTrackingEnabled: true } },
      },
    })

    return row === null
      ? null
      : {
          id: row.id,
          reporterId: row.reporterId,
          assigneeId: row.assigneeId,
          archived: row.archivedAt !== null,
          estimateMinutes: row.timeEstimateMinutes,
          enabled: row.project.timeTrackingEnabled,
        }
  }

  /** Vrai quand le projet suit le temps. */
  async enabled(projectId: string): Promise<boolean> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { timeTrackingEnabled: true },
    })

    return project?.timeTrackingEnabled ?? false
  }

  /** Le fuseau choisi par la personne ; `null` quand elle suit celui de l'instance. */
  async timeZoneOf(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timeZone: true },
    })

    return user?.timeZone ?? null
  }

  /** Temps saisi sur le ticket et sommes de ses sous-tâches, en une requête ; les saisies de tous comptent. */
  async sums(issueId: string): Promise<TimeSums> {
    const rows = await this.prisma.$queryRaw<
      {
        logged: number
        subtask_count: number
        subtask_estimate: number | null
        subtask_logged: number
      }[]
    >`
      SELECT
        (SELECT COALESCE(SUM(w."minutes"), 0)::int FROM "work_log" w WHERE w."issue_id" = ${issueId}::uuid) AS logged,
        COUNT(c."id")::int AS subtask_count,
        SUM(c."time_estimate_minutes")::int AS subtask_estimate,
        COALESCE((SELECT SUM(w."minutes") FROM "work_log" w JOIN "issue" s ON s."id" = w."issue_id"
          JOIN "issue_type" st ON st."id" = s."type_id"
          WHERE s."parent_id" = ${issueId}::uuid AND st."is_subtask"), 0)::int AS subtask_logged
      FROM "issue" c JOIN "issue_type" t ON t."id" = c."type_id" AND t."is_subtask"
      WHERE c."parent_id" = ${issueId}::uuid`
    const row = rows[0]

    return {
      logged: row?.logged ?? 0,
      subtaskCount: row?.subtask_count ?? 0,
      subtaskEstimate: row?.subtask_estimate ?? null,
      subtaskLogged: row?.subtask_logged ?? 0,
    }
  }

  /** Les saisies du ticket que `viewer` peut voir, de la plus récente à la plus ancienne. */
  async list(issueId: string, viewer: TimeViewer): Promise<WorkLogRecord[]> {
    const rows = await this.prisma.workLog.findMany({
      where: viewer.seesAll ? { issueId } : { issueId, userId: viewer.userId },
      select: LOG_SELECT,
      orderBy: [{ workedOn: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    })

    return rows.map(toRecord)
  }

  /** Une saisie du ticket que `viewer` peut voir ; `null` sinon, qu'elle n'existe pas ou soit celle d'un autre. */
  async find(issueId: string, id: string, viewer: TimeViewer): Promise<StoredLog | null> {
    const row = await this.prisma.workLog.findFirst({
      where: viewer.seesAll ? { id, issueId } : { id, issueId, userId: viewer.userId },
      select: { id: true, userId: true, workedOn: true },
    })

    return row === null ? null : { ...row, workedOn: fromDay(row.workedOn) as string }
  }

  async create(issueId: string, actorId: string, input: NewWorkLog): Promise<WorkLogRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.workLog.create({
        data: {
          issueId,
          userId: actorId,
          workedOn: toDate(input.workedOn),
          minutes: input.minutes,
          note: input.note ?? '',
        },
        select: LOG_SELECT,
      })
      await this.recordLog(tx, issueId, actorId, 'added')

      return toRecord(created)
    })
  }

  /** Change la saisie ; `null` quand elle n'est plus là. */
  async update(
    issueId: string,
    id: string,
    actorId: string,
    change: WorkLogChange,
  ): Promise<WorkLogRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.workLog.updateManyAndReturn({
        where: { id, issueId },
        data: {
          ...(change.minutes === undefined ? {} : { minutes: change.minutes }),
          ...(change.workedOn === undefined ? {} : { workedOn: toDate(change.workedOn) }),
          ...(change.note === undefined ? {} : { note: change.note }),
        },
        select: { id: true },
      })
      if (updated.length === 0) {
        return null
      }
      await this.recordLog(tx, issueId, actorId, 'edited')
      const row = await tx.workLog.findUniqueOrThrow({ where: { id }, select: LOG_SELECT })

      return toRecord(row)
    })
  }

  /** Supprime la saisie ; faux quand elle n'est plus là. */
  async remove(issueId: string, id: string, actorId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.workLog.deleteMany({ where: { id, issueId } })
      if (removed.count === 0) {
        return false
      }
      await this.recordLog(tx, issueId, actorId, 'deleted')

      return true
    })
  }

  /** Pose ou retire l'estimation, avec sa ligne d'historique ; rien n'est écrit quand elle ne change pas. */
  async setEstimate(issueId: string, actorId: string, minutes: number | null): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.issue.findUniqueOrThrow({
        where: { id: issueId },
        select: { timeEstimateMinutes: true },
      })
      if (current.timeEstimateMinutes === minutes) {
        return
      }
      await tx.issue.update({ where: { id: issueId }, data: { timeEstimateMinutes: minutes } })
      await tx.issueChange.create({
        data: {
          issueId,
          actorId,
          field: TIME_ESTIMATE_FIELD,
          ...(current.timeEstimateMinutes === null ? {} : { before: current.timeEstimateMinutes }),
          ...(minutes === null ? {} : { after: minutes }),
        },
      })
    })
  }

  private async recordLog(
    tx: Prisma.TransactionClient,
    issueId: string,
    actorId: string,
    action: TimeLogAction,
  ): Promise<void> {
    await tx.issueChange.create({
      data: { issueId, actorId, field: TIME_LOG_FIELD, after: action },
    })
  }
}
