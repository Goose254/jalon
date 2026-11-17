// -- Imports internes --
import { Prisma } from '../../database/generated/client.js'

type Ref = { id: string; name: string }

/**
 * Change en une fois le sprint ou la version corrigée de ces tickets : la version d'écriture monte d'un cran, et chaque
 * ticket reçoit sa ligne d'historique. `rows` dit pour chacun la valeur d'avant ; `to` celle d'après.
 */
export const moveTickets = async (
  tx: Prisma.TransactionClient,
  actorId: string | null,
  column: 'sprintId' | 'fixVersionId',
  rows: readonly { id: string; before: Ref | null }[],
  to: Ref | null,
): Promise<void> => {
  if (rows.length === 0) {
    return
  }
  await tx.issue.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data: { [column]: to?.id ?? null, version: { increment: 1 } },
  })
  await tx.issueChange.createMany({
    data: rows.map((row) => ({
      issueId: row.id,
      actorId,
      field: column === 'sprintId' ? 'sprint' : 'fixVersion',
      before: row.before === null ? Prisma.DbNull : row.before,
      after: to === null ? Prisma.DbNull : to,
    })),
  })
}
