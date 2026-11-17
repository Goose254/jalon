// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { FIELD_SELECT, toFieldView } from './field-definitions.repo.js'
import { hasCode, withPlace } from './field-positions.js'
import type { OptionChange } from './field.schemas.js'
import { ACTIVE_OPTIONS_MAX } from './fields.types.js'
import type { CustomFieldView } from './fields.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { lockProject } from '../workflow/project-counter.repo.js'

export type OptionRefusal = 'name_taken' | 'limit_reached' | 'bad_order' | 'wrong_kind'

/** `null` quand le champ ou l'option n'existe pas dans le projet. */
export type OptionWriteResult = CustomFieldView | OptionRefusal | null

export type OptionRemoval = 'deleted' | 'not_found' | 'in_use'

const OPTION_ORDER: Prisma.CustomFieldOptionOrderByWithRelationInput[] = [
  { position: 'asc' },
  { createdAt: 'asc' },
]

/** Vrai quand un ticket du projet a choisi cette option, que le champ soit à choix simple ou multiple. */
const isChosen = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  key: string,
  optionId: string,
): Promise<boolean> => {
  const rows = await tx.$queryRaw<
    unknown[]
  >`SELECT 1 FROM "issue" WHERE "project_id" = ${projectId}::uuid AND ("custom" -> ${key}::text) @> to_jsonb(${optionId}::text) LIMIT 1`

  return rows.length > 0
}

/** Options d'un champ à choix : chaque écriture se fait sous le verrou du projet, bornée par le projet et le champ. */
@Injectable()
export class FieldOptionRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Ajoute l'option à la fin ; seuls les champs à choix en ont. */
  async add(projectId: string, fieldId: string, label: string): Promise<OptionWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const field = await this.field(tx, projectId, fieldId)
        if (field === null) {
          return null
        }
        if (field.kind !== 'select' && field.kind !== 'multi_select') {
          return 'wrong_kind'
        }
        const options = await tx.customFieldOption.findMany({
          where: { fieldId },
          select: { archived: true },
        })
        if (options.filter((option) => !option.archived).length >= ACTIVE_OPTIONS_MAX) {
          return 'limit_reached'
        }
        await tx.customFieldOption.create({
          data: { fieldId, label, labelKey: label.toLowerCase(), position: options.length },
        })

        return await this.read(tx, fieldId)
      })
    } catch (error) {
      return this.refusal(error)
    }
  }

  async update(
    projectId: string,
    fieldId: string,
    optionId: string,
    change: OptionChange,
  ): Promise<OptionWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        if (!(await this.owns(tx, projectId, fieldId, optionId))) {
          return null
        }
        if (change.label !== undefined) {
          await tx.customFieldOption.update({
            where: { id: optionId },
            data: { label: change.label, labelKey: change.label.toLowerCase() },
          })
        }
        if (change.position !== undefined) {
          await this.renumber(tx, fieldId, (ids) => withPlace(ids, optionId, change.position))
        }

        return await this.read(tx, fieldId)
      })
    } catch (error) {
      return this.refusal(error)
    }
  }

  /** Range les options dans l'ordre donné, qui doit les contenir toutes une fois. */
  async reorder(
    projectId: string,
    fieldId: string,
    ids: readonly string[],
  ): Promise<OptionWriteResult> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      if ((await this.field(tx, projectId, fieldId)) === null) {
        return null
      }
      const known = await tx.customFieldOption.findMany({
        where: { fieldId },
        select: { id: true },
      })
      if (known.length !== ids.length || !known.every((row) => ids.includes(row.id))) {
        return 'bad_order'
      }
      await this.renumber(tx, fieldId, () => [...ids])

      return await this.read(tx, fieldId)
    })
  }

  /** Archive ou restaure ; restaurer une option alors que le champ a déjà le maximum d'options actives est refusé. */
  async setArchived(
    projectId: string,
    fieldId: string,
    optionId: string,
    archived: boolean,
  ): Promise<OptionWriteResult> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      if (!(await this.owns(tx, projectId, fieldId, optionId))) {
        return null
      }
      const current = await tx.customFieldOption.findUniqueOrThrow({
        where: { id: optionId },
        select: { archived: true },
      })
      if (
        !archived &&
        current.archived &&
        (await tx.customFieldOption.count({ where: { fieldId, archived: false } })) >=
          ACTIVE_OPTIONS_MAX
      ) {
        return 'limit_reached'
      }
      await tx.customFieldOption.update({ where: { id: optionId }, data: { archived } })

      return await this.read(tx, fieldId)
    })
  }

  /** Supprime l'option : refusé tant qu'un ticket l'a choisie. */
  async remove(projectId: string, fieldId: string, optionId: string): Promise<OptionRemoval> {
    return this.prisma.$transaction(async (tx): Promise<OptionRemoval> => {
      await lockProject(tx, projectId)
      const field = await this.field(tx, projectId, fieldId)
      if (field === null || !(await this.owns(tx, projectId, fieldId, optionId))) {
        return 'not_found'
      }
      if (await isChosen(tx, projectId, field.key, optionId)) {
        return 'in_use'
      }
      await tx.customFieldOption.delete({ where: { id: optionId } })

      return 'deleted'
    })
  }

  private refusal(error: unknown): OptionRefusal {
    if (hasCode(error, 'P2002')) {
      return 'name_taken'
    }
    throw error
  }

  private field(
    tx: Prisma.TransactionClient,
    projectId: string,
    fieldId: string,
  ): Promise<{ key: string; kind: string } | null> {
    return tx.customField.findFirst({
      where: { id: fieldId, projectId },
      select: { key: true, kind: true },
    })
  }

  private async owns(
    tx: Prisma.TransactionClient,
    projectId: string,
    fieldId: string,
    optionId: string,
  ): Promise<boolean> {
    return (
      (await tx.customFieldOption.count({
        where: { id: optionId, fieldId, field: { projectId } },
      })) > 0
    )
  }

  private async read(tx: Prisma.TransactionClient, fieldId: string): Promise<CustomFieldView> {
    return toFieldView(
      await tx.customField.findUniqueOrThrow({ where: { id: fieldId }, select: FIELD_SELECT }),
    )
  }

  private async renumber(
    tx: Prisma.TransactionClient,
    fieldId: string,
    arrange: (ids: string[]) => string[],
  ): Promise<void> {
    const rows = await tx.customFieldOption.findMany({
      where: { fieldId },
      select: { id: true, position: true },
      orderBy: OPTION_ORDER,
    })
    const current = new Map(rows.map((row) => [row.id, row.position]))
    for (const [index, id] of arrange(rows.map((row) => row.id)).entries()) {
      if (current.get(id) !== index) {
        await tx.customFieldOption.update({ where: { id }, data: { position: index } })
      }
    }
  }
}
