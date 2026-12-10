// -- Imports bibliothèques --
import {
  AUTOMATION_RULES_MAX,
  automationActionSchema,
  automationConditionsSchema,
  automationTriggerSchema,
} from '@jalon/shared'
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import type { RuleDefinition, RuleRecord } from './automation.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { withPlace } from '../fields/field-positions.js'
import { lockProject } from '../workflow/project-counter.repo.js'

const RULE_ORDER = [{ position: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as const

type RuleRow = Prisma.AutomationRuleGetPayload<object>

const actionsSchema = z.array(automationActionSchema)

/** Relecture tolérante : une définition que le catalogue ne reconnaît plus rend la règle inapplicable, jamais une erreur. */
const readDefinition = (row: RuleRow): RuleDefinition | null => {
  const trigger = automationTriggerSchema.safeParse(row.trigger)
  const conditions = automationConditionsSchema.safeParse(row.conditions)
  const actions = actionsSchema.safeParse(row.actions)

  return trigger.success && conditions.success && actions.success
    ? { trigger: trigger.data, conditions: conditions.data, actions: actions.data }
    : null
}

const toRecord = (row: RuleRow): RuleRecord => ({
  id: row.id,
  projectId: row.projectId,
  name: row.name,
  enabled: row.enabled,
  position: row.position,
  definition: readDefinition(row),
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

const definitionData = (
  definition: RuleDefinition,
): {
  triggerType: string
  trigger: Prisma.InputJsonObject
  conditions: Prisma.InputJsonObject
  actions: Prisma.InputJsonArray
} => ({
  triggerType: definition.trigger.type,
  trigger: definition.trigger as Prisma.InputJsonObject,
  conditions: definition.conditions as Prisma.InputJsonObject,
  actions: definition.actions as Prisma.InputJsonArray,
})

export type RuleInput = { name: string; enabled: boolean; definition: RuleDefinition }

export type RuleChange = {
  name?: string
  enabled?: boolean
  definition?: RuleDefinition
  position?: number
}

/**
 * Règles d'automatisation d'un projet : toute lecture et toute écriture est bornée par le projet ; les écritures qui
 * comptent ou rangent les règles prennent son verrou.
 */
@Injectable()
export class AutomationRuleRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<RuleRecord[]> {
    const rows = await this.prisma.automationRule.findMany({
      where: { projectId },
      orderBy: [...RULE_ORDER],
    })

    return rows.map(toRecord)
  }

  async find(projectId: string, id: string): Promise<RuleRecord | null> {
    const row = await this.prisma.automationRule.findFirst({ where: { id, projectId } })

    return row === null ? null : toRecord(row)
  }

  /** Crée la règle à la fin de la liste ; `limit_reached` quand le projet en a déjà le nombre maximal. */
  async create(projectId: string, input: RuleInput): Promise<RuleRecord | 'limit_reached'> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const count = await tx.automationRule.count({ where: { projectId } })
      if (count >= AUTOMATION_RULES_MAX) {
        return 'limit_reached'
      }
      const row = await tx.automationRule.create({
        data: {
          projectId,
          name: input.name,
          enabled: input.enabled,
          position: count,
          ...definitionData(input.definition),
        },
      })

      return toRecord(row)
    })
  }

  /** Applique les changements ; `null` quand la règle n'existe pas dans le projet. */
  async update(projectId: string, id: string, change: RuleChange): Promise<RuleRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const found = await tx.automationRule.updateMany({
        where: { id, projectId },
        data: {
          ...(change.name === undefined ? {} : { name: change.name }),
          ...(change.enabled === undefined ? {} : { enabled: change.enabled }),
          ...(change.definition === undefined ? {} : definitionData(change.definition)),
        },
      })
      if (found.count === 0) {
        return null
      }
      if (change.position !== undefined) {
        await this.renumber(tx, projectId, (ids) => withPlace(ids, id, change.position))
      }

      return toRecord(await tx.automationRule.findUniqueOrThrow({ where: { id } }))
    })
  }

  /** Range les règles dans l'ordre donné, qui doit les contenir toutes une fois. */
  async reorder(projectId: string, ids: readonly string[]): Promise<RuleRecord[] | 'bad_order'> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const known = await tx.automationRule.findMany({ where: { projectId }, select: { id: true } })
      if (known.length !== ids.length || !known.every((row) => ids.includes(row.id))) {
        return 'bad_order'
      }
      await this.renumber(tx, projectId, () => [...ids])
      const rows = await tx.automationRule.findMany({
        where: { projectId },
        orderBy: [...RULE_ORDER],
      })

      return rows.map(toRecord)
    })
  }

  /** Supprime la règle et son journal ; `null` quand elle n'existe pas dans le projet. */
  async remove(projectId: string, id: string): Promise<RuleRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const row = await tx.automationRule.findFirst({ where: { id, projectId } })
      if (row === null) {
        return null
      }
      await tx.automationRule.delete({ where: { id } })
      await this.renumber(tx, projectId, (ids) => ids)

      return toRecord(row)
    })
  }

  /** Les règles actives du projet pour ces déclencheurs, dans l'ordre ; aucune pour un projet archivé. */
  async enabledFor(projectId: string, triggerTypes: readonly string[]): Promise<RuleRecord[]> {
    const rows = await this.prisma.automationRule.findMany({
      where: {
        projectId,
        enabled: true,
        triggerType: { in: [...triggerTypes] },
        project: { archivedAt: null },
      },
      orderBy: [...RULE_ORDER],
    })

    return rows.map(toRecord)
  }

  /** Les règles actives de ce déclencheur planifié, sur tous les projets qui ne sont pas archivés. */
  async scheduled(triggerType: string): Promise<RuleRecord[]> {
    const rows = await this.prisma.automationRule.findMany({
      where: { enabled: true, triggerType, project: { archivedAt: null } },
      orderBy: [{ projectId: 'asc' }, ...RULE_ORDER],
    })

    return rows.map(toRecord)
  }

  /** Le responsable du projet, ou `null` ; `undefined` quand le projet n'existe pas. */
  async projectLead(projectId: string): Promise<string | null | undefined> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { leadId: true },
    })

    return project === null ? undefined : project.leadId
  }

  /** Vrai quand le statut est un statut du projet. */
  async statusExists(projectId: string, statusId: string): Promise<boolean> {
    return (await this.prisma.issueStatus.count({ where: { id: statusId, projectId } })) > 0
  }

  /** Statuts et types du projet, par identifiant : de quoi juger les références d'une règle. */
  async definitions(projectId: string): Promise<{ statusIds: Set<string>; typeIds: Set<string> }> {
    const [statuses, types] = await Promise.all([
      this.prisma.issueStatus.findMany({ where: { projectId }, select: { id: true } }),
      this.prisma.issueType.findMany({ where: { projectId }, select: { id: true } }),
    ])

    return {
      statusIds: new Set(statuses.map((row) => row.id)),
      typeIds: new Set(types.map((row) => row.id)),
    }
  }

  /** Remet les positions de 0 à n-1 selon l'ordre que `arrange` donne aux identifiants actuels. */
  private async renumber(
    tx: Prisma.TransactionClient,
    projectId: string,
    arrange: (ids: string[]) => string[],
  ): Promise<void> {
    const rows = await tx.automationRule.findMany({
      where: { projectId },
      select: { id: true, position: true },
      orderBy: [...RULE_ORDER],
    })
    const current = new Map(rows.map((row) => [row.id, row.position]))
    for (const [index, id] of arrange(rows.map((row) => row.id)).entries()) {
      if (current.get(id) !== index) {
        await tx.automationRule.update({ where: { id }, data: { position: index } })
      }
    }
  }
}
