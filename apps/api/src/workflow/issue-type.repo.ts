// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { lockProject } from './project-counter.repo.js'
import type { IssueTypeView } from './workflow.types.js'
import { PrismaService } from '../database/prisma.service.js'

export type NewIssueType = {
  name: string
  icon?: string
  color?: string
  isEpic?: boolean
  isSubtask?: boolean
}
export type IssueTypeChange = Partial<NewIssueType>

export type TypeWriteResult =
  IssueTypeView | 'name_taken' | 'epic_has_children' | 'type_in_use' | 'invalid_kind' | null

const SELECTION = {
  id: true,
  name: true,
  icon: true,
  color: true,
  isEpic: true,
  isSubtask: true,
  position: true,
  _count: { select: { issues: true } },
} as const

const toView = ({
  _count,
  ...type
}: {
  id: string
  name: string
  icon: string
  color: string
  isEpic: boolean
  isSubtask: boolean
  position: number
  _count: { issues: number }
}): IssueTypeView => ({ ...type, issueCount: _count.issues })

const hasCode = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === code

/** Types de ticket d'un projet : toute lecture et toute écriture est bornée par le projet. */
@Injectable()
export class IssueTypeRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<IssueTypeView[]> {
    const rows = await this.prisma.issueType.findMany({
      where: { projectId },
      select: SELECTION,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })

    return rows.map(toView)
  }

  async find(projectId: string, id: string): Promise<IssueTypeView | null> {
    const row = await this.prisma.issueType.findFirst({
      where: { id, projectId },
      select: SELECTION,
    })

    return row === null ? null : toView(row)
  }

  /** Crée le type à la fin de la liste ; `'name_taken'` quand le nom existe dans le projet. */
  async create(projectId: string, input: NewIssueType): Promise<IssueTypeView | 'name_taken'> {
    try {
      const last = await this.prisma.issueType.aggregate({
        where: { projectId },
        _max: { position: true },
      })
      const row = await this.prisma.issueType.create({
        data: { projectId, ...input, position: (last._max.position ?? -1) + 1 },
        select: SELECTION,
      })

      return toView(row)
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /**
   * Applique les changements ; `null` quand le type n'existe pas dans le projet. Un type qui cesse d'être un epic
   * alors que des tickets de ce type ont des enfants est refusé.
   */
  async update(projectId: string, id: string, change: IssueTypeChange): Promise<TypeWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const current = await tx.issueType.findFirst({
          where: { id, projectId },
          select: { id: true, isEpic: true, isSubtask: true, _count: { select: { issues: true } } },
        })
        if (current === null) {
          return null
        }
        if ((change.isEpic ?? current.isEpic) && (change.isSubtask ?? current.isSubtask)) {
          return 'invalid_kind'
        }
        // Un type qui porte déjà des tickets ne devient pas une sous-tâche, et ne cesse pas de l'être : ni parent à
        // imposer aux uns, ni parent à retirer aux autres.
        if (
          change.isSubtask !== undefined &&
          change.isSubtask !== current.isSubtask &&
          current._count.issues > 0
        ) {
          return 'type_in_use'
        }
        if (change.isEpic === false) {
          const parents = await tx.issue.count({ where: { typeId: id, children: { some: {} } } })
          if (parents > 0) {
            return 'epic_has_children'
          }
        }
        const row = await tx.issueType.update({ where: { id }, data: change, select: SELECTION })

        return toView(row)
      })
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /** Supprime un type inutilisé : `in_use` tant qu'un ticket le porte (la clé étrangère le garantit). */
  async delete(projectId: string, id: string): Promise<'deleted' | 'not_found' | 'in_use'> {
    try {
      const result = await this.prisma.issueType.deleteMany({ where: { id, projectId } })

      return result.count === 0 ? 'not_found' : 'deleted'
    } catch (error) {
      if (hasCode(error, 'P2003')) {
        return 'in_use'
      }
      throw error
    }
  }
}
