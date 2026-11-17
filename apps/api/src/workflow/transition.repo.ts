// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { TransitionView } from './workflow.types.js'
import { PrismaService } from '../database/prisma.service.js'

export type NewTransition = {
  name: string
  fromStatusId: string | null
  toStatusId: string
  roleIds: readonly string[]
}

export type TransitionChange = Partial<NewTransition>

/** `bad_reference` : un statut n'est pas du projet, ou un rôle n'existe plus. */
export type TransitionWriteResult = TransitionView | 'bad_reference' | null

const SELECTION = {
  id: true,
  name: true,
  fromStatusId: true,
  toStatusId: true,
  roles: { select: { roleId: true } },
} as const

const toView = ({
  roles,
  ...transition
}: {
  id: string
  name: string
  fromStatusId: string | null
  toStatusId: string
  roles: { roleId: string }[]
}): TransitionView => ({ ...transition, roleIds: roles.map((role) => role.roleId).sort() })

const hasCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code

/** Transitions d'un projet : toute lecture et toute écriture est bornée par le projet. */
@Injectable()
export class TransitionRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<TransitionView[]> {
    const rows = await this.prisma.workflowTransition.findMany({
      where: { projectId },
      select: SELECTION,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    return rows.map(toView)
  }

  async find(projectId: string, id: string): Promise<TransitionView | null> {
    const row = await this.prisma.workflowTransition.findFirst({
      where: { id, projectId },
      select: SELECTION,
    })

    return row === null ? null : toView(row)
  }

  async create(projectId: string, input: NewTransition): Promise<TransitionWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (!(await this.statusesBelong(tx, projectId, [input.fromStatusId, input.toStatusId]))) {
          return 'bad_reference' as const
        }
        const row = await tx.workflowTransition.create({
          data: {
            projectId,
            name: input.name,
            fromStatusId: input.fromStatusId,
            toStatusId: input.toStatusId,
            roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
          },
          select: SELECTION,
        })

        return toView(row)
      })
    } catch (error) {
      if (hasCode(error, 'P2003')) {
        return 'bad_reference'
      }
      throw error
    }
  }

  /** `null` quand la transition n'existe pas dans le projet ; une liste de rôles remplace l'ancienne. */
  async update(
    projectId: string,
    id: string,
    change: TransitionChange,
  ): Promise<TransitionWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.workflowTransition.findFirst({
          where: { id, projectId },
          select: { id: true },
        })
        if (current === null) {
          return null
        }
        const refs = [change.fromStatusId, change.toStatusId].filter((ref) => ref !== undefined)
        if (!(await this.statusesBelong(tx, projectId, refs))) {
          return 'bad_reference' as const
        }
        if (change.roleIds !== undefined) {
          await tx.workflowTransitionRole.deleteMany({ where: { transitionId: id } })
          await tx.workflowTransitionRole.createMany({
            data: change.roleIds.map((roleId) => ({ transitionId: id, roleId })),
          })
        }
        const row = await tx.workflowTransition.update({
          where: { id },
          data: {
            ...(change.name === undefined ? {} : { name: change.name }),
            ...(change.fromStatusId === undefined ? {} : { fromStatusId: change.fromStatusId }),
            ...(change.toStatusId === undefined ? {} : { toStatusId: change.toStatusId }),
          },
          select: SELECTION,
        })

        return toView(row)
      })
    } catch (error) {
      if (hasCode(error, 'P2003')) {
        return 'bad_reference'
      }
      throw error
    }
  }

  async delete(projectId: string, id: string): Promise<boolean> {
    const result = await this.prisma.workflowTransition.deleteMany({ where: { id, projectId } })

    return result.count > 0
  }

  /** Les passages qui partent du statut donné ou de n'importe lequel, avec les rôles qui les ouvrent. */
  async leavingStatus(projectId: string, statusId: string): Promise<TransitionView[]> {
    const rows = await this.prisma.workflowTransition.findMany({
      where: { projectId, OR: [{ fromStatusId: null }, { fromStatusId: statusId }] },
      select: SELECTION,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    return rows.map(toView)
  }

  /** Vrai quand chaque identifiant non nul est un statut du projet. */
  private async statusesBelong(
    tx: Pick<PrismaService, 'issueStatus'>,
    projectId: string,
    ids: readonly (string | null)[],
  ): Promise<boolean> {
    const wanted = [...new Set(ids.filter((id) => id !== null))]
    const found = await tx.issueStatus.count({ where: { projectId, id: { in: wanted } } })

    return found === wanted.length
  }
}
