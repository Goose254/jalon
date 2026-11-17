// -- Imports internes --
import { allOf, TICKETS_FROM } from './ticket-conditions.repo.js'
import type { TicketCondition } from './ticket-conditions.repo.js'
import { Prisma } from '../../database/generated/client.js'

/**
 * Ce par quoi on groupe : le statut (tableau), le type (résumé de version) ou le sprint ouvert, actif ou planifié (backlog :
 * un ticket d'un sprint clos compte comme un ticket sans sprint).
 */
export type GroupColumn = 'status_id' | 'type_id' | 'open_sprint'

export type GroupSlice = {
  /** Tickets du groupe qui satisfont les conditions de comptage. */
  total: number
  /** Leurs points, sommés par la base. */
  points: number
  /** Les `cap` premiers de la page demandée, dans l'ordre du rang. */
  ids: string[]
}

/**
 * Pour chaque groupe : le nombre de tickets, leurs points et les identifiants des `cap` premiers dans l'ordre du rang.
 * Deux requêtes quel que soit le nombre de groupes ou de tickets : la base numérote les tickets de chaque groupe et ne
 * garde que les premiers. `pageConditions` ajoute au comptage ce qui borne la page (un curseur).
 */
export const topPerGroup = async (
  db: Prisma.TransactionClient,
  column: GroupColumn,
  countConditions: readonly TicketCondition[],
  pageConditions: readonly TicketCondition[],
  cap: number,
): Promise<Map<string | null, GroupSlice>> => {
  const group =
    column === 'open_sprint'
      ? Prisma.sql`CASE WHEN sp."state" IN ('active', 'planned') THEN i."sprint_id" END`
      : Prisma.raw(`i."${column}"`)
  const [totals, page] = await Promise.all([
    db.$queryRaw<{ key: string | null; total: number; points: number }[]>`
      SELECT ${group} AS key, COUNT(*)::int AS total, COALESCE(SUM(i."points"), 0)::float8 AS points
      ${TICKETS_FROM} ${allOf(countConditions)} GROUP BY ${group}`,
    db.$queryRaw<{ id: string; key: string | null }[]>`
      SELECT ranked."id", ranked."key" FROM (
        SELECT i."id", ${group} AS key,
               ROW_NUMBER() OVER (PARTITION BY ${group} ORDER BY i."rank", i."number") AS rn
        ${TICKETS_FROM} ${allOf([...countConditions, ...pageConditions])}
      ) ranked WHERE ranked.rn <= ${cap} ORDER BY ranked."key", ranked.rn`,
  ])
  const groups = new Map<string | null, GroupSlice>(
    totals.map((row) => [row.key, { total: row.total, points: row.points, ids: [] }]),
  )
  for (const row of page) {
    groups.get(row.key)?.ids.push(row.id)
  }

  return groups
}
