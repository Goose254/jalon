// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { Day } from './engine/days.js'
import type { OverviewDue, OverviewStalled, OverviewWorkload } from './overview.types.js'
import type { Prisma } from '../database/generated/client.js'
import { toUserRef } from '../identity/user-ref.js'
import { fromDay } from '../planning/shared/planning-date.js'

/** Tickets à échéance listés au plus. */
export const OVERVIEW_DUE_MAX = 5

/** Jours sans changement au-delà desquels un ticket en cours est dit stagnant. */
export const OVERVIEW_STALLED_DAYS = 14

/** Tickets stagnants listés au plus. */
export const OVERVIEW_STALLED_MAX = 5

/** Responsables listés au plus dans la charge ; les suivants sont additionnés. */
export const OVERVIEW_ASSIGNEES_MAX = 8

type DueRow = {
  id: string
  number: number
  title: string
  due: Date
  status_id: string
  status_name: string
  category: IssueStatusCategory
  overdue_n: number
  soon_n: number
}

type StalledRow = {
  id: string
  number: number
  title: string
  updated_at: Date
  status_id: string
  status_name: string
  category: IssueStatusCategory
  assignee_name: string | null
  total: number
}

type WorkloadRow = {
  part: 'top' | 'others' | 'none'
  rk: number
  n: number
  id: string | null
  displayName: string | null
  kind: 'person' | 'service_account' | null
  avatarKind: string | null
  avatarColor: string | null
  avatarPreset: string | null
  avatarVersion: number | null
}

/**
 * Les tickets non terminés en retard ou à échéance d'ici `until` inclus : les deux comptes et les premiers par
 * échéance, en une requête (les comptes sont pris sur toutes les lignes avant la limite).
 */
export const readDue = async (
  db: Prisma.TransactionClient,
  projectId: string,
  projectKey: string,
  today: Day,
  until: Day,
): Promise<OverviewDue> => {
  const rows = await db.$queryRaw<DueRow[]>`
    SELECT i."id", i."number", i."title", i."due_date" AS due,
      s."id" AS status_id, s."name" AS status_name, s."category",
      (COUNT(*) FILTER (WHERE i."due_date" < ${today}::date) OVER ())::int AS overdue_n,
      (COUNT(*) FILTER (WHERE i."due_date" >= ${today}::date) OVER ())::int AS soon_n
    FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
    WHERE i."project_id" = ${projectId}::uuid AND i."archived_at" IS NULL AND s."category" <> 'done'
      AND i."due_date" IS NOT NULL AND i."due_date" <= ${until}::date
    ORDER BY i."due_date", i."number"
    LIMIT ${OVERVIEW_DUE_MAX}`

  return {
    overdue: rows[0]?.overdue_n ?? 0,
    soon: rows[0]?.soon_n ?? 0,
    issues: rows.map((row) => {
      const dueDate = fromDay(row.due) ?? today

      return {
        id: row.id,
        key: `${projectKey}-${row.number}`,
        number: row.number,
        title: row.title,
        dueDate,
        overdue: dueDate < today,
        status: { id: row.status_id, name: row.status_name, category: row.category },
      }
    }),
  }
}

/**
 * Les tickets en cours non archivés dont le dernier changement précède `before` à 00:00 UTC : le compte pris sur
 * toutes les lignes et les plus anciens d'abord, en une requête. La comparaison ne dépend pas du fuseau de la session.
 */
export const readStalled = async (
  db: Prisma.TransactionClient,
  projectId: string,
  projectKey: string,
  before: Day,
): Promise<OverviewStalled> => {
  const rows = await db.$queryRaw<StalledRow[]>`
    SELECT i."id", i."number", i."title", i."updated_at",
      s."id" AS status_id, s."name" AS status_name, s."category",
      u."display_name" AS assignee_name,
      (COUNT(*) OVER ())::int AS total
    FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
      LEFT JOIN "user" u ON u."id" = i."assignee_id"
    WHERE i."project_id" = ${projectId}::uuid AND i."archived_at" IS NULL AND s."category" = 'in_progress'
      AND i."updated_at" < ((${before}::date)::timestamp AT TIME ZONE 'UTC')
    ORDER BY i."updated_at", i."number"
    LIMIT ${OVERVIEW_STALLED_MAX}`

  return {
    days: OVERVIEW_STALLED_DAYS,
    before,
    count: rows[0]?.total ?? 0,
    issues: rows.map((row) => ({
      id: row.id,
      key: `${projectKey}-${row.number}`,
      number: row.number,
      title: row.title,
      updatedAt: row.updated_at.toISOString(),
      status: { id: row.status_id, name: row.status_name, category: row.category },
      assignee: row.assignee_name,
    })),
  }
}

/**
 * Les tickets non terminés par responsable : les `OVERVIEW_ASSIGNEES_MAX` comptes les plus chargés avec de quoi
 * dessiner leur avatar, la somme des suivants et les tickets sans responsable, en une requête.
 */
export const readWorkload = async (
  db: Prisma.TransactionClient,
  projectId: string,
): Promise<OverviewWorkload> => {
  const rows = await db.$queryRaw<WorkloadRow[]>`
    WITH g AS (
      SELECT i."assignee_id", COUNT(*)::int AS n
      FROM "issue" i JOIN "issue_status" s ON s."id" = i."status_id"
      WHERE i."project_id" = ${projectId}::uuid AND i."archived_at" IS NULL AND s."category" <> 'done'
      GROUP BY i."assignee_id"
    ),
    ranked AS (
      SELECT g."assignee_id", g.n,
        ROW_NUMBER() OVER (ORDER BY g.n DESC, u."display_name", g."assignee_id")::int AS rk
      FROM g JOIN "user" u ON u."id" = g."assignee_id"
    )
    SELECT 'top' AS part, r.rk, r.n, u."id", u."display_name" AS "displayName", u."kind"::text AS kind,
      u."avatar_kind"::text AS "avatarKind", u."avatar_color" AS "avatarColor",
      u."avatar_preset" AS "avatarPreset", u."avatar_version" AS "avatarVersion"
    FROM ranked r JOIN "user" u ON u."id" = r."assignee_id"
    WHERE r.rk <= ${OVERVIEW_ASSIGNEES_MAX}
    UNION ALL
    SELECT 'others', 0, COALESCE(SUM(r.n), 0)::int, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    FROM ranked r WHERE r.rk > ${OVERVIEW_ASSIGNEES_MAX}
    UNION ALL
    SELECT 'none', 0, COALESCE(SUM(g.n), 0)::int, NULL, NULL, NULL, NULL, NULL, NULL, NULL
    FROM g WHERE g."assignee_id" IS NULL`
  const workload: OverviewWorkload = { assignees: [], unassigned: 0, others: 0 }
  for (const row of [...rows].sort((a, b) => a.rk - b.rk)) {
    if (row.part === 'others') {
      workload.others = row.n
    } else if (row.part === 'none') {
      workload.unassigned = row.n
    } else if (row.id !== null && row.displayName !== null && row.kind !== null) {
      workload.assignees.push({
        assignee: toUserRef({
          id: row.id,
          displayName: row.displayName,
          kind: row.kind,
          avatarKind: row.avatarKind ?? 'initials',
          avatarColor: row.avatarColor,
          avatarPreset: row.avatarPreset,
          avatarVersion: row.avatarVersion ?? 0,
        }),
        count: row.n,
      })
    }
  }

  return workload
}
