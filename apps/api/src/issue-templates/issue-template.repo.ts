// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { NewTemplate, TemplateChange } from './issue-template.schemas.js'
import { TEMPLATES_MAX } from './issue-template.types.js'
import type { IssueTemplateView } from './issue-template.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { hasCode, withPlace } from '../fields/field-positions.js'
import type { JsonObject } from '../issues/issue.types.js'
import { lockProject } from '../workflow/project-counter.repo.js'

export type TemplateRefusal = 'name_taken' | 'limit_reached' | 'unknown_type' | 'bad_order'

export type TemplateWriteResult = IssueTemplateView | TemplateRefusal | null

const TEMPLATE_SELECT = {
  id: true,
  name: true,
  summary: true,
  typeId: true,
  titlePrefix: true,
  description: true,
  priority: true,
  labels: true,
  isDefault: true,
  position: true,
} as const

const TEMPLATE_ORDER = [{ position: 'asc' }, { nameKey: 'asc' }] as const

type TemplateRow = Prisma.IssueTemplateGetPayload<{ select: typeof TEMPLATE_SELECT }>

const toView = (row: TemplateRow): IssueTemplateView => ({
  ...row,
  description: (row.description as JsonObject | null) ?? null,
  labels: row.labels ?? [],
})

/** Une description absente est un NULL de colonne, pas un JSON nul. */
const descriptionData = (
  description: JsonObject | null | undefined,
): { description?: Prisma.InputJsonObject | typeof Prisma.DbNull } =>
  description === undefined
    ? {}
    : {
        description: description === null ? Prisma.DbNull : (description as Prisma.InputJsonObject),
      }

const typeBelongs = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  typeId: string,
): Promise<boolean> => (await tx.issueType.count({ where: { projectId, id: typeId } })) === 1

/** Retire le défaut des autres modèles du type : le modèle `keepId` reste le seul. */
const clearOtherDefaults = (
  tx: Prisma.TransactionClient,
  typeId: string,
  keepId: string,
): Promise<Prisma.BatchPayload> =>
  tx.issueTemplate.updateMany({
    where: { typeId, isDefault: true, id: { not: keepId } },
    data: { isDefault: false },
  })

/** Modèles de ticket d'un projet : toute lecture et toute écriture est bornée par le projet, sous son verrou. */
@Injectable()
export class IssueTemplateRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<IssueTemplateView[]> {
    const rows = await this.prisma.issueTemplate.findMany({
      where: { projectId },
      select: TEMPLATE_SELECT,
      orderBy: [...TEMPLATE_ORDER],
    })

    return rows.map(toView)
  }

  async find(projectId: string, id: string): Promise<IssueTemplateView | null> {
    const row = await this.prisma.issueTemplate.findFirst({
      where: { id, projectId },
      select: TEMPLATE_SELECT,
    })

    return row === null ? null : toView(row)
  }

  /** Crée le modèle à la fin de la liste ; marqué par défaut, il retire le défaut du modèle précédent du type. */
  async create(projectId: string, input: NewTemplate): Promise<TemplateWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const count = await tx.issueTemplate.count({ where: { projectId } })
        if (count >= TEMPLATES_MAX) {
          return 'limit_reached'
        }
        if (!(await typeBelongs(tx, projectId, input.typeId))) {
          return 'unknown_type'
        }
        if (input.isDefault === true) {
          await tx.issueTemplate.updateMany({
            where: { typeId: input.typeId, isDefault: true },
            data: { isDefault: false },
          })
        }
        const created = await tx.issueTemplate.create({
          data: {
            projectId,
            typeId: input.typeId,
            name: input.name,
            nameKey: input.name.toLowerCase(),
            summary: input.summary ?? '',
            titlePrefix: input.titlePrefix ?? '',
            ...descriptionData(input.description),
            priority: input.priority ?? null,
            labels: input.labels ?? [],
            isDefault: input.isDefault ?? false,
            position: count,
          },
          select: TEMPLATE_SELECT,
        })

        return toView(created)
      })
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /**
   * Applique les changements ; `null` quand le modèle n'existe pas dans le projet. Un modèle par défaut qui change de
   * type, ou qui devient par défaut, retire le défaut de l'autre modèle de son type.
   */
  async update(
    projectId: string,
    id: string,
    change: TemplateChange,
  ): Promise<TemplateWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const current = await tx.issueTemplate.findFirst({
          where: { id, projectId },
          select: { isDefault: true },
        })
        if (current === null) {
          return null
        }
        if (change.typeId !== undefined && !(await typeBelongs(tx, projectId, change.typeId))) {
          return 'unknown_type'
        }
        const updated = await tx.issueTemplate.update({
          where: { id },
          data: {
            ...(change.name === undefined
              ? {}
              : { name: change.name, nameKey: change.name.toLowerCase() }),
            ...(change.summary === undefined ? {} : { summary: change.summary }),
            ...(change.typeId === undefined ? {} : { typeId: change.typeId }),
            ...(change.titlePrefix === undefined ? {} : { titlePrefix: change.titlePrefix }),
            ...descriptionData(change.description),
            ...(change.priority === undefined ? {} : { priority: change.priority }),
            ...(change.labels === undefined ? {} : { labels: change.labels }),
            // Le défaut se repose après le retrait de l'autre : l'index unique partiel le refuserait sinon.
            isDefault: false,
          },
          select: { typeId: true },
        })
        if (change.isDefault ?? current.isDefault) {
          await clearOtherDefaults(tx, updated.typeId, id)
          await tx.issueTemplate.update({ where: { id }, data: { isDefault: true } })
        }
        if (change.position !== undefined) {
          await this.renumber(tx, projectId, (ids) => withPlace(ids, id, change.position))
        }

        return toView(
          await tx.issueTemplate.findUniqueOrThrow({ where: { id }, select: TEMPLATE_SELECT }),
        )
      })
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /** Range les modèles dans l'ordre donné, qui doit les contenir tous une fois. */
  async reorder(
    projectId: string,
    ids: readonly string[],
  ): Promise<IssueTemplateView[] | 'bad_order'> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const known = await tx.issueTemplate.findMany({ where: { projectId }, select: { id: true } })
      if (known.length !== ids.length || !known.every((row) => ids.includes(row.id))) {
        return 'bad_order'
      }
      await this.renumber(tx, projectId, () => [...ids])
      const rows = await tx.issueTemplate.findMany({
        where: { projectId },
        select: TEMPLATE_SELECT,
        orderBy: [...TEMPLATE_ORDER],
      })

      return rows.map(toView)
    })
  }

  /** Supprime le modèle et rend ce qu'il était ; `null` quand il n'existe pas dans le projet. */
  async remove(projectId: string, id: string): Promise<IssueTemplateView | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const row = await tx.issueTemplate.findFirst({
        where: { id, projectId },
        select: TEMPLATE_SELECT,
      })
      if (row === null) {
        return null
      }
      await tx.issueTemplate.delete({ where: { id } })
      await this.renumber(tx, projectId, (ids) => ids)

      return toView(row)
    })
  }

  /** Remet les positions de 0 à n-1 selon l'ordre que `arrange` donne aux identifiants actuels. */
  private async renumber(
    tx: Prisma.TransactionClient,
    projectId: string,
    arrange: (ids: string[]) => string[],
  ): Promise<void> {
    const rows = await tx.issueTemplate.findMany({
      where: { projectId },
      select: { id: true, position: true },
      orderBy: [...TEMPLATE_ORDER],
    })
    const current = new Map(rows.map((row) => [row.id, row.position]))
    for (const [index, id] of arrange(rows.map((row) => row.id)).entries()) {
      if (current.get(id) !== index) {
        await tx.issueTemplate.update({ where: { id }, data: { position: index } })
      }
    }
  }
}
