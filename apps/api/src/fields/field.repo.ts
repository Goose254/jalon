// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { storedOf } from './custom-values.js'
import {
  FIELD_ORDER,
  FIELD_SELECT,
  loadDefinitions,
  toFieldView,
} from './field-definitions.repo.js'
import { freeKey, keyFromName } from './field-key.js'
import { hasCode, withPlace } from './field-positions.js'
import type { FieldChange, NewField } from './field.schemas.js'
import { ACTIVE_FIELDS_MAX } from './fields.types.js'
import type { CustomFieldView, StoredCustom } from './fields.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { lockProject } from '../workflow/project-counter.repo.js'

export type FieldRefusal = 'name_taken' | 'limit_reached' | 'unknown_type' | 'bad_order'

export type FieldWriteResult = CustomFieldView | FieldRefusal | null

export type FieldRemoval = 'deleted' | 'not_found' | 'in_use'

/** Vrai quand chaque type désigné est un type du projet. */
const typesBelong = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  typeIds: readonly string[],
): Promise<boolean> =>
  typeIds.length === 0 ||
  (await tx.issueType.count({ where: { projectId, id: { in: [...typeIds] } } })) === typeIds.length

/** Vrai quand un ticket du projet porte une valeur pour cette clé de champ. */
export const holdsValue = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  key: string,
): Promise<boolean> => {
  const rows = await tx.$queryRaw<
    unknown[]
  >`SELECT 1 FROM "issue" WHERE "project_id" = ${projectId}::uuid AND jsonb_exists("custom", ${key}) LIMIT 1`

  return rows.length > 0
}

/** Définitions des champs d'un projet : toute lecture et toute écriture est bornée par le projet, sous son verrou. */
@Injectable()
export class FieldRepo {
  constructor(private readonly prisma: PrismaService) {}

  list(projectId: string): Promise<CustomFieldView[]> {
    return loadDefinitions(this.prisma, projectId)
  }

  /** Valeurs rangées dans un ticket du projet, hors de toute définition. */
  async storedValues(projectId: string, issueId: string): Promise<StoredCustom> {
    const row = await this.prisma.issue.findFirst({
      where: { id: issueId, projectId },
      select: { custom: true },
    })

    return storedOf(row?.custom)
  }

  async find(projectId: string, id: string): Promise<CustomFieldView | null> {
    const row = await this.prisma.customField.findFirst({
      where: { id, projectId },
      select: FIELD_SELECT,
    })

    return row === null ? null : toFieldView(row)
  }

  /** Crée le champ à la fin de la liste, avec une clé tirée du nom. */
  async create(projectId: string, input: NewField): Promise<FieldWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const rows = await tx.customField.findMany({
          where: { projectId },
          select: { key: true, archived: true },
        })
        if (rows.filter((row) => !row.archived).length >= ACTIVE_FIELDS_MAX) {
          return 'limit_reached'
        }
        const typeIds = input.typeIds ?? []
        if (!(await typesBelong(tx, projectId, typeIds))) {
          return 'unknown_type'
        }
        const created = await tx.customField.create({
          data: {
            projectId,
            key: freeKey(keyFromName(input.name), new Set(rows.map((row) => row.key))),
            name: input.name,
            nameKey: input.name.toLowerCase(),
            kind: input.kind,
            required: input.required ?? false,
            position: rows.length,
            typeIds,
          },
          select: FIELD_SELECT,
        })

        return toFieldView(created)
      })
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /** Applique les changements ; `null` quand le champ n'existe pas dans le projet. */
  async update(projectId: string, id: string, change: FieldChange): Promise<FieldWriteResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        if ((await tx.customField.count({ where: { id, projectId } })) === 0) {
          return null
        }
        if (change.typeIds !== undefined && !(await typesBelong(tx, projectId, change.typeIds))) {
          return 'unknown_type'
        }
        await tx.customField.update({
          where: { id },
          data: {
            ...(change.name === undefined
              ? {}
              : { name: change.name, nameKey: change.name.toLowerCase() }),
            ...(change.required === undefined ? {} : { required: change.required }),
            ...(change.typeIds === undefined ? {} : { typeIds: change.typeIds }),
          },
        })
        if (change.position !== undefined) {
          await this.renumber(tx, projectId, (ids) => withPlace(ids, id, change.position))
        }

        return await this.read(tx, id)
      })
    } catch (error) {
      if (hasCode(error, 'P2002')) {
        return 'name_taken'
      }
      throw error
    }
  }

  /** Range les champs dans l'ordre donné, qui doit les contenir tous une fois. */
  async reorder(
    projectId: string,
    ids: readonly string[],
  ): Promise<CustomFieldView[] | 'bad_order'> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const known = await tx.customField.findMany({ where: { projectId }, select: { id: true } })
      if (known.length !== ids.length || !known.every((row) => ids.includes(row.id))) {
        return 'bad_order'
      }
      await this.renumber(tx, projectId, () => [...ids])

      return loadDefinitions(tx, projectId)
    })
  }

  /** Archive ou restaure ; restaurer un champ alors que le projet a déjà le maximum de champs actifs est refusé. */
  async setArchived(projectId: string, id: string, archived: boolean): Promise<FieldWriteResult> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const current = await tx.customField.findFirst({
        where: { id, projectId },
        select: { archived: true },
      })
      if (current === null) {
        return null
      }
      if (
        !archived &&
        current.archived &&
        (await tx.customField.count({ where: { projectId, archived: false } })) >= ACTIVE_FIELDS_MAX
      ) {
        return 'limit_reached'
      }
      await tx.customField.update({ where: { id }, data: { archived } })

      return await this.read(tx, id)
    })
  }

  /** Supprime le champ et ses options : refusé tant qu'un ticket porte une valeur pour lui. */
  async remove(projectId: string, id: string): Promise<FieldRemoval> {
    return this.prisma.$transaction(async (tx): Promise<FieldRemoval> => {
      await lockProject(tx, projectId)
      const field = await tx.customField.findFirst({
        where: { id, projectId },
        select: { key: true },
      })
      if (field === null) {
        return 'not_found'
      }
      if (await holdsValue(tx, projectId, field.key)) {
        return 'in_use'
      }
      await tx.customField.delete({ where: { id } })

      return 'deleted'
    })
  }

  private async read(tx: Prisma.TransactionClient, id: string): Promise<CustomFieldView> {
    return toFieldView(
      await tx.customField.findUniqueOrThrow({ where: { id }, select: FIELD_SELECT }),
    )
  }

  /** Remet les positions de 0 à n-1 selon l'ordre que `arrange` donne aux identifiants actuels. */
  private async renumber(
    tx: Prisma.TransactionClient,
    projectId: string,
    arrange: (ids: string[]) => string[],
  ): Promise<void> {
    const rows = await tx.customField.findMany({
      where: { projectId },
      select: { id: true, position: true },
      orderBy: FIELD_ORDER,
    })
    const current = new Map(rows.map((row) => [row.id, row.position]))
    for (const [index, id] of arrange(rows.map((row) => row.id)).entries()) {
      if (current.get(id) !== index) {
        await tx.customField.update({ where: { id }, data: { position: index } })
      }
    }
  }
}
