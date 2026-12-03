import type { AccountsContext } from './accounts.js'

/** Une ligne d'historique construite à la main : le champ, ses valeurs et l'instant (ISO). */
export type HistoryRow = {
  field: string
  at: string
  before?: unknown
  after?: unknown
  actorId?: string | null
}

/** Une valeur absente ou nulle reste absente : la colonne prend alors NULL. */
const json = (value: unknown): never | undefined =>
  value === undefined || value === null ? undefined : (value as never)

/**
 * Remplace tout l'historique du ticket par `rows`, avec les dates données : l'API ne date pas dans le passé, et les
 * rapports se lisent dans ces dates. À n'utiliser que sur des données de test.
 */
export const rewriteHistory = async (
  context: AccountsContext,
  issueId: string,
  rows: readonly HistoryRow[],
): Promise<void> => {
  await context.prisma.issueChange.deleteMany({ where: { issueId } })
  for (const row of rows) {
    await context.prisma.issueChange.create({
      data: {
        issueId,
        actorId: row.actorId ?? null,
        field: row.field,
        before: json(row.before),
        after: json(row.after),
        createdAt: new Date(row.at),
      },
    })
  }
}

/** Vide les rapports en cache d'un projet : une relecture après une modification ne doit pas voir l'ancienne valeur. */
export const forgetReports = async (context: AccountsContext): Promise<void> => {
  const keys = await context.valkey.client.keys('jalon:report:*')
  if (keys.length > 0) {
    await context.valkey.client.del(...keys)
  }
}
