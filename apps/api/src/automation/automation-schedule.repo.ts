// -- Imports bibliothèques --
import type { AutomationConditions, AutomationTrigger } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/** Un ticket à traiter par une règle planifiée, avec l'occurrence de son déclencheur. */
export type Candidate = { issueId: string; occurrence: string }

type Scheduled = Extract<AutomationTrigger, { type: 'issue.stale' | 'issue.due' }>

/** Les conditions de la règle en SQL : la sélection ne rend que des tickets qui peuvent la déclencher. */
const conditionsSql = (conditions: AutomationConditions): Prisma.Sql[] => [
  ...(conditions.typeIds === undefined
    ? []
    : [Prisma.sql`i.type_id = ANY(${conditions.typeIds}::uuid[])`]),
  ...(conditions.priorities === undefined
    ? []
    : [Prisma.sql`i.priority::text = ANY(${conditions.priorities}::text[])`]),
  ...(conditions.categories === undefined
    ? []
    : [Prisma.sql`s.category::text = ANY(${conditions.categories}::text[])`]),
  ...(conditions.label === undefined
    ? []
    : [
        Prisma.sql`EXISTS (
          SELECT 1 FROM issue_label il JOIN label l ON l.id = il.label_id
          WHERE il.issue_id = i.id AND l.name_key = ${conditions.label.toLowerCase()}
        )`,
      ]),
  ...(conditions.subtask === undefined ? [] : [Prisma.sql`t.is_subtask = ${conditions.subtask}`]),
  ...(conditions.unassigned === undefined ? [] : [Prisma.sql`i.assignee_id IS NULL`]),
]

/**
 * L'occurrence d'un déclencheur planifié pour un ticket : sa dernière modification pour un ticket sans changement, son
 * échéance pour une échéance. Calculée en SQL, elle se compare au repère du ticket sans conversion de format.
 */
const occurrenceSql = (trigger: Scheduled): Prisma.Sql =>
  trigger.type === 'issue.stale'
    ? Prisma.sql`'stale:' || floor(extract(epoch FROM i.updated_at) * 1000)::bigint::text`
    : Prisma.sql`'due:' || i.due_date::text`

/** La fenêtre du déclencheur, à `today` (une date `AAAA-MM-JJ` en UTC) et `now`. */
const windowSql = (trigger: Scheduled, now: Date, today: string): Prisma.Sql => {
  if (trigger.type === 'issue.stale') {
    return Prisma.sql`i.updated_at <= ${new Date(now.getTime() - trigger.days * 86_400_000)}`
  }

  return trigger.when === 'before'
    ? Prisma.sql`i.due_date >= ${today}::date AND i.due_date <= ${today}::date + ${trigger.days}::int`
    : Prisma.sql`i.due_date <= ${today}::date - ${trigger.days}::int`
}

/** Sélection des tickets d'une règle planifiée : non terminés, non archivés, dans la fenêtre, pas encore traités. */
@Injectable()
export class AutomationScheduleRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Au plus `limit` tickets du projet de la règle pour cette occurrence de son déclencheur, les plus anciens d'abord. */
  async candidates(
    rule: { id: string; projectId: string; trigger: Scheduled; conditions: AutomationConditions },
    now: Date,
    limit: number,
  ): Promise<Candidate[]> {
    const today = now.toISOString().slice(0, 10)
    const occurrence = occurrenceSql(rule.trigger)
    const filters = [
      Prisma.sql`i.project_id = ${rule.projectId}::uuid`,
      Prisma.sql`i.archived_at IS NULL`,
      Prisma.sql`s.category <> 'done'`,
      windowSql(rule.trigger, now, today),
      ...conditionsSql(rule.conditions),
      Prisma.sql`NOT EXISTS (
        SELECT 1 FROM automation_marker m
        WHERE m.rule_id = ${rule.id}::uuid AND m.issue_id = i.id AND m.occurrence = ${occurrence}
      )`,
    ]
    const order =
      rule.trigger.type === 'issue.stale' ? Prisma.sql`i.updated_at` : Prisma.sql`i.due_date`
    const rows = await this.prisma.$queryRaw<{ id: string; occurrence: string }[]>(Prisma.sql`
      SELECT i.id, ${occurrence} AS occurrence
      FROM issue i
      JOIN issue_status s ON s.id = i.status_id
      JOIN issue_type t ON t.id = i.type_id
      WHERE ${Prisma.join(filters, ' AND ')}
      ORDER BY ${order}, i.id
      LIMIT ${limit}
    `)

    return rows.map((row) => ({ issueId: row.id, occurrence: row.occurrence }))
  }
}
