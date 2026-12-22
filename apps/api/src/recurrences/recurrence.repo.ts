// -- Imports bibliothèques --
import { RECURRENCES_MAX, storedRecurrenceScheduleSchema } from '@jalon/shared'
import type { RecurrenceAssignee } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { RecurrenceContent, RecurrenceRecord } from './recurrence.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'
import type { UserRef } from '../identity/user-ref.js'
import type { JsonObject } from '../issues/issue.types.js'
import { lockProject } from '../workflow/project-counter.repo.js'

const SELECT = {
  id: true,
  projectId: true,
  project: { select: { leadId: true, archivedAt: true } },
  name: true,
  enabled: true,
  typeId: true,
  title: true,
  description: true,
  priority: true,
  labels: true,
  assigneeTarget: true,
  assigneeId: true,
  dueDays: true,
  schedule: true,
  waitForPrevious: true,
  nextRunAt: true,
  occurrences: true,
  failures: true,
  pausedAt: true,
  lastIssue: { select: { status: { select: { category: true } } } },
  createdAt: true,
} as const

const ORDER = [{ createdAt: 'asc' }, { id: 'asc' }] as const

type Row = Prisma.TicketRecurrenceGetPayload<{ select: typeof SELECT }>

const assigneeOf = (row: Pick<Row, 'assigneeTarget' | 'assigneeId'>): RecurrenceAssignee =>
  row.assigneeTarget === 'user' && row.assigneeId !== null
    ? { to: 'user', userId: row.assigneeId }
    : { to: row.assigneeTarget === 'lead' ? 'lead' : 'nobody' }

const toRecord = ({
  assigneeTarget,
  assigneeId,
  lastIssue,
  description,
  schedule,
  ...row
}: Row): RecurrenceRecord => ({
  ...row,
  description: (description as JsonObject | null) ?? null,
  assignee: assigneeOf({ assigneeTarget, assigneeId }),
  schedule: storedRecurrenceScheduleSchema.parse(schedule),
  previousOpen: lastIssue !== null && lastIssue.status.category !== 'done',
})

/** Les colonnes du contenu ; une description absente est un NULL de colonne, pas un JSON nul. */
const contentData = ({
  description,
  assignee,
  ...content
}: Partial<RecurrenceContent>): Partial<Prisma.TicketRecurrenceUncheckedCreateInput> => ({
  ...content,
  ...(description === undefined
    ? {}
    : {
        description: description === null ? Prisma.DbNull : (description as Prisma.InputJsonObject),
      }),
  ...(assignee === undefined
    ? {}
    : {
        assigneeTarget: assignee.to,
        assigneeId: assignee.to === 'user' ? assignee.userId : null,
      }),
})

/** Ce qu'une écriture change en plus du contenu : l'activation et la prochaine occurrence. */
export type RecurrenceState = Partial<
  Pick<RecurrenceRecord, 'enabled' | 'nextRunAt' | 'failures' | 'pausedAt'>
>

/** Récurrences d'un projet : toute lecture et toute écriture est bornée par le projet, les écritures sous son verrou. */
@Injectable()
export class RecurrenceRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<RecurrenceRecord[]> {
    const rows = await this.prisma.ticketRecurrence.findMany({
      where: { projectId },
      select: SELECT,
      orderBy: [...ORDER],
    })

    return rows.map(toRecord)
  }

  async find(projectId: string, id: string): Promise<RecurrenceRecord | null> {
    const row = await this.prisma.ticketRecurrence.findFirst({
      where: { id, projectId },
      select: SELECT,
    })

    return row === null ? null : toRecord(row)
  }

  /** Les comptes que les récurrences désignent, par identifiant. */
  async assignees(records: readonly RecurrenceRecord[]): Promise<Map<string, UserRef>> {
    const ids = records.flatMap(({ assignee }) => (assignee.to === 'user' ? [assignee.userId] : []))
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: USER_REF_SELECT,
    })

    return new Map(users.map((user) => [user.id, toUserRef(user)]))
  }

  /** Les récurrences actives dont l'heure est passée, hors projets archivés, de la plus en retard à la moins. */
  async due(now: Date, limit: number): Promise<RecurrenceRecord[]> {
    const rows = await this.prisma.ticketRecurrence.findMany({
      where: { enabled: true, nextRunAt: { lte: now }, project: { archivedAt: null } },
      select: SELECT,
      orderBy: [{ nextRunAt: 'asc' }, { id: 'asc' }],
      take: limit,
    })

    return rows.map(toRecord)
  }

  /** Crée la récurrence ; `limit_reached` quand le projet en a déjà le nombre maximal. */
  async create(
    projectId: string,
    content: RecurrenceContent,
    state: { enabled: boolean; nextRunAt: Date | null },
  ): Promise<RecurrenceRecord | 'limit_reached'> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      if ((await tx.ticketRecurrence.count({ where: { projectId } })) >= RECURRENCES_MAX) {
        return 'limit_reached'
      }
      const row = await tx.ticketRecurrence.create({
        data: {
          projectId,
          name: content.name,
          typeId: content.typeId,
          title: content.title,
          schedule: content.schedule,
          ...contentData(content),
          ...state,
        },
        select: SELECT,
      })

      return toRecord(row)
    })
  }

  /**
   * Applique le contenu et l'état que `state` tire de la récurrence lue sous le verrou ; `null` quand elle n'existe pas
   * dans le projet.
   */
  async update(
    projectId: string,
    id: string,
    content: Partial<RecurrenceContent>,
    state: (current: RecurrenceRecord) => RecurrenceState,
  ): Promise<RecurrenceRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const current = await tx.ticketRecurrence.findFirst({
        where: { id, projectId },
        select: SELECT,
      })
      if (current === null) {
        return null
      }
      const row = await tx.ticketRecurrence.update({
        where: { id },
        data: { ...contentData(content), ...state(toRecord(current)) },
        select: SELECT,
      })

      return toRecord(row)
    })
  }

  /** Supprime la récurrence et son journal ; `null` quand elle n'existe pas dans le projet. Ses tickets restent. */
  async remove(projectId: string, id: string): Promise<RecurrenceRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const row = await tx.ticketRecurrence.findFirst({ where: { id, projectId }, select: SELECT })
      if (row === null) {
        return null
      }
      await tx.ticketRecurrence.delete({ where: { id } })

      return toRecord(row)
    })
  }
}
