// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { lockProject } from './project-counter.repo.js'
import type { IssueStatusView } from './workflow.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

export type NewIssueStatus = { name: string; category: IssueStatusCategory; position?: number }
export type IssueStatusChange = Partial<NewIssueStatus> & { wipLimit?: number | null }

export type StatusWriteResult = IssueStatusView | 'name_taken' | 'last_done_status' | null

export type StatusRemoval =
  | { kind: 'deleted'; moved: number }
  | { kind: 'not_found' | 'last_status' | 'last_done_status' | 'in_use' | 'bad_target' }

const SELECTION = {
  id: true,
  name: true,
  category: true,
  position: true,
  wipLimit: true,
  _count: { select: { issues: true } },
} as const

const toView = ({
  _count,
  ...status
}: {
  id: string
  name: string
  category: IssueStatusCategory
  position: number
  wipLimit: number | null
  _count: { issues: number }
}): IssueStatusView => ({ ...status, issueCount: _count.issues })

const hasCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code

/** Statuts d'un projet : toute lecture et toute écriture est bornée par le projet. */
@Injectable()
export class IssueStatusRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<IssueStatusView[]> {
    const rows = await this.prisma.issueStatus.findMany({
      where: { projectId },
      select: SELECTION,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })

    return rows.map(toView)
  }

  /** Vrai quand les limites d'en-cours du projet refusent un déplacement. */
  async wipBlocking(projectId: string): Promise<boolean> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { wipLimitsBlocking: true },
    })

    return project?.wipLimitsBlocking ?? false
  }

  /** Jours après lesquels un ticket terminé s'archive seul ; `null` pour jamais. */
  async autoArchiveDays(projectId: string): Promise<number | null> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { autoArchiveDays: true },
    })

    return project?.autoArchiveDays ?? null
  }

  async setAutoArchiveDays(projectId: string, days: number | null): Promise<void> {
    await this.prisma.project.update({ where: { id: projectId }, data: { autoArchiveDays: days } })
  }

  async setWipBlocking(projectId: string, blocking: boolean): Promise<void> {
    await this.prisma.project.update({
      where: { id: projectId },
      data: { wipLimitsBlocking: blocking },
    })
  }

  async find(projectId: string, id: string): Promise<IssueStatusView | null> {
    const row = await this.prisma.issueStatus.findFirst({
      where: { id, projectId },
      select: SELECTION,
    })

    return row === null ? null : toView(row)
  }

  /** Crée le statut à la place demandée (la fin par défaut) ; `'name_taken'` quand le nom existe dans le projet. */
  async create(projectId: string, input: NewIssueStatus): Promise<IssueStatusView | 'name_taken'> {
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const created = await tx.issueStatus.create({
          data: {
            projectId,
            name: input.name,
            category: input.category,
            position: await tx.issueStatus.count({ where: { projectId } }),
          },
          select: { id: true },
        })
        if (input.position !== undefined) {
          await this.place(tx, projectId, created.id, input.position)
        }

        return created.id
      })

      return (await this.find(projectId, id)) as IssueStatusView
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /**
   * Renomme, change la catégorie ou la place ; `null` quand le statut n'existe pas dans le projet. Le dernier statut
   * de la catégorie terminée ne la quitte pas.
   */
  async update(
    projectId: string,
    id: string,
    change: IssueStatusChange,
  ): Promise<StatusWriteResult> {
    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const current = await tx.issueStatus.findFirst({
          where: { id, projectId },
          select: { category: true },
        })
        if (current === null) {
          return null
        }
        if (
          change.category !== undefined &&
          change.category !== 'done' &&
          current.category === 'done' &&
          (await tx.issueStatus.count({ where: { projectId, category: 'done' } })) === 1
        ) {
          return 'last_done_status' as const
        }
        if (
          change.name !== undefined ||
          change.category !== undefined ||
          change.wipLimit !== undefined
        ) {
          await tx.issueStatus.update({
            where: { id },
            data: {
              ...(change.name === undefined ? {} : { name: change.name }),
              ...(change.category === undefined ? {} : { category: change.category }),
              ...(change.wipLimit === undefined ? {} : { wipLimit: change.wipLimit }),
            },
          })
        }
        if (change.position !== undefined) {
          await this.place(tx, projectId, id, change.position)
        }

        return 'updated' as const
      })

      return outcome === 'updated' ? await this.find(projectId, id) : outcome
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /**
   * Supprime le statut. S'il contient des tickets, ils passent d'abord au statut `moveTo` et chacun reçoit une
   * ligne d'historique de `actorId` ; sans destination, le statut reste. Ses transitions partent avec lui.
   */
  async remove(
    projectId: string,
    id: string,
    moveTo: string | null,
    actorId: string,
  ): Promise<StatusRemoval> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<StatusRemoval> => {
        await lockProject(tx, projectId)
        const status = await tx.issueStatus.findFirst({
          where: { id, projectId },
          select: { name: true, category: true },
        })
        if (status === null) {
          return { kind: 'not_found' }
        }
        if ((await tx.issueStatus.count({ where: { projectId } })) === 1) {
          return { kind: 'last_status' }
        }
        if (
          status.category === 'done' &&
          (await tx.issueStatus.count({ where: { projectId, category: 'done' } })) === 1
        ) {
          return { kind: 'last_done_status' }
        }
        const issues = await tx.issue.findMany({ where: { statusId: id }, select: { id: true } })
        let moved = 0
        if (issues.length > 0) {
          if (moveTo === null) {
            return { kind: 'in_use' }
          }
          const target =
            moveTo === id
              ? null
              : await tx.issueStatus.findFirst({
                  where: { id: moveTo, projectId },
                  select: { id: true, name: true },
                })
          if (target === null) {
            return { kind: 'bad_target' }
          }
          const ids = issues.map((issue) => issue.id)
          await tx.issue.updateMany({
            where: { id: { in: ids } },
            data: { statusId: target.id, version: { increment: 1 } },
          })
          await tx.issueChange.createMany({
            data: ids.map((issueId) => ({
              issueId,
              actorId,
              field: 'status',
              before: { id, name: status.name },
              after: { id: target.id, name: target.name },
            })),
          })
          moved = ids.length
        }
        await tx.issueStatus.delete({ where: { id } })

        return { kind: 'deleted', moved }
      })
    } catch (error) {
      if (hasCode(error, 'P2003')) {
        return { kind: 'in_use' }
      }
      throw error
    }
  }

  /** Remet les positions de 0 à n-1 en plaçant le statut à `position` (la fin quand elle est absente ou trop grande). */
  private async place(
    tx: Prisma.TransactionClient,
    projectId: string,
    id: string,
    position: number | undefined,
  ): Promise<void> {
    const rows = await tx.issueStatus.findMany({
      where: { projectId },
      select: { id: true, position: true },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })
    const ordered = rows.filter((row) => row.id !== id)
    const at = Math.min(position ?? ordered.length, ordered.length)
    ordered.splice(at, 0, { id, position: at })
    for (const [index, row] of ordered.entries()) {
      if (row.position !== index || row.id === id) {
        await tx.issueStatus.update({ where: { id: row.id }, data: { position: index } })
      }
    }
  }
}
