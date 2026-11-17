import type { AccountsContext } from './accounts.js'
import type { PrismaService } from '../../src/database/prisma.service.js'

/** Un client qui compte chaque requête envoyée à la base, modèles et requêtes brutes comprises. */
export const countingClient = (
  context: AccountsContext,
): { client: PrismaService; count: () => number } => {
  let queries = 0
  const client = context.prisma.$extends({
    query: {
      $allOperations({ args, query }) {
        queries += 1

        return query(args)
      },
    },
  })

  return { client: client as unknown as PrismaService, count: () => queries }
}
