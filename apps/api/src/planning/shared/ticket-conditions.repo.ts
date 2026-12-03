// -- Imports internes --
import { Prisma } from '../../database/generated/client.js'

/**
 * Tables des requêtes de lecture des tickets : `i` le ticket, `s` son statut, `t` son type, `sp` son sprint (s'il en a un).
 * Les lectures du backlog, du
 * tableau et des versions bornent chaque groupe par une requête, ce que Prisma ne sait pas exprimer.
 */
export const TICKETS_FROM = Prisma.sql`FROM "issue" i
  JOIN "issue_status" s ON s."id" = i."status_id"
  JOIN "issue_type" t ON t."id" = i."type_id"
  LEFT JOIN "sprint" sp ON sp."id" = i."sprint_id"`

export type TicketCondition = Prisma.Sql

export const inProject = (projectId: string): TicketCondition =>
  Prisma.sql`i."project_id" = ${projectId}::uuid`

export const notEpic = Prisma.sql`t."is_epic" = false`

/** Une sous-tâche rattachée à son parent n'a pas de ligne à elle dans le backlog ni sur le tableau par défaut. */
export const notSubtask = Prisma.sql`(t."is_subtask" = false OR i."parent_id" IS NULL)`

export const notDone = Prisma.sql`s."category" <> 'done'`

/** Les tickets actifs : ni les archivés. */
export const notArchived = Prisma.sql`i."archived_at" IS NULL`

/** Quand le ticket est passé à son statut terminé : son dernier changement de statut, ou sa création sans changement. */
const DONE_SINCE = Prisma.sql`COALESCE(
  (SELECT MAX(c."created_at") FROM "issue_change" c WHERE c."issue_id" = i."id" AND c."field" = 'status'),
  i."created_at")`

/**
 * Les tickets terminés avant `cutoff` et hors du sprint actif : ce que la colonne terminée du tableau replie et que
 * l'archivage retient. Un ticket du sprint actif n'est jamais ancien.
 */
export const doneBefore = (cutoff: Date): TicketCondition =>
  Prisma.sql`(s."category" = 'done' AND sp."state" IS DISTINCT FROM 'active' AND ${DONE_SINCE} < ${cutoff}::timestamptz)`

/** Tout sauf les tickets que `doneBefore` désigne. */
export const notDoneBefore = (cutoff: Date): TicketCondition =>
  Prisma.sql`NOT ${doneBefore(cutoff)}`

export const inSprint = (sprintId: string): TicketCondition =>
  Prisma.sql`i."sprint_id" = ${sprintId}::uuid`

/** Aucun ticket : le tableau d'un projet à sprints sans sprint actif. */
export const NONE: TicketCondition = Prisma.sql`false`

export const inVersion = (versionId: string): TicketCondition =>
  Prisma.sql`i."version_id" = ${versionId}::uuid`

/** Les tickets qui suivent le curseur dans l'ordre du rang, le numéro départageant deux rangs égaux. */
export const afterRank = (rank: string, number: number): TicketCondition =>
  Prisma.sql`(i."rank" COLLATE "C" > ${rank}::text COLLATE "C" OR (i."rank" = ${rank}::text AND i."number" > ${number}))`

/** Les filtres du tableau : chacun est facultatif, tous doivent tenir. */
export type BoardFilter = {
  /** Identifiants de comptes, `none` (sans responsable) ou `me`. */
  assignee?: string[]
  /** Un epic, ou `none` pour les tickets sans epic. */
  epic?: string
  type?: string[]
  /** Étiquettes : le ticket les porte toutes. */
  label?: string[]
  /** Texte cherché dans le titre, sans tenir compte de la casse. */
  q?: string
}

export const boardConditions = (filter: BoardFilter, userId: string): TicketCondition[] => {
  const conditions: TicketCondition[] = []
  if (filter.assignee !== undefined) {
    const ids = filter.assignee
      .filter((value) => value !== 'none')
      .map((value) => (value === 'me' ? userId : value))
    const parts = [
      ...(ids.length > 0 ? [Prisma.sql`i."assignee_id" = ANY(${ids}::uuid[])`] : []),
      ...(filter.assignee.includes('none') ? [Prisma.sql`i."assignee_id" IS NULL`] : []),
    ]
    conditions.push(Prisma.sql`(${Prisma.join(parts, ' OR ')})`)
  }
  if (filter.epic !== undefined) {
    conditions.push(
      filter.epic === 'none'
        ? Prisma.sql`i."parent_id" IS NULL`
        : Prisma.sql`i."parent_id" = ${filter.epic}::uuid`,
    )
  }
  if (filter.type !== undefined) {
    conditions.push(Prisma.sql`i."type_id" = ANY(${filter.type}::uuid[])`)
  }
  for (const name of filter.label ?? []) {
    conditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "issue_label" il JOIN "label" l ON l."id" = il."label_id"
        WHERE il."issue_id" = i."id" AND l."name_key" = ${name.toLowerCase()})`,
    )
  }
  if (filter.q !== undefined) {
    conditions.push(Prisma.sql`strpos(lower(i."title"), ${filter.q.toLowerCase()}) > 0`)
  }

  return conditions
}

/** Les conditions réunies en un `WHERE`. */
export const allOf = (conditions: readonly TicketCondition[]): Prisma.Sql =>
  Prisma.sql`WHERE ${Prisma.join([...conditions], ' AND ')}`
