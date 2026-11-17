// -- Imports internes --
import type { PagePlacement } from './page.types.js'
import type { Prisma } from '../database/generated/client.js'
import { rankBetween } from '../planning/rank/rank-key.js'

/** Les pages sœurs de la place : même espace, même parent, hors la page déplacée. */
const siblings = (
  spaceId: string,
  parentId: string | null,
  selfId: string | null,
): Prisma.PageWhereInput => ({
  spaceId,
  parentId,
  ...(selfId === null ? {} : { id: { not: selfId } }),
})

/**
 * Le rang d'une page placée parmi ses sœurs, ou `null` quand le repère donné n'est pas l'une d'elles. Tout le
 * monde compte pour les voisines, archivées et cachées comprises : le rang ne dépend pas de qui le demande.
 */
export const rankFor = async (
  tx: Prisma.TransactionClient,
  spaceId: string,
  parentId: string | null,
  selfId: string | null,
  placement: PagePlacement,
): Promise<string | null> => {
  const where = siblings(spaceId, parentId, selfId)
  if ('at' in placement) {
    if (placement.at === 'top') {
      const first = await tx.page.findFirst({
        where,
        orderBy: { rank: 'asc' },
        select: { rank: true },
      })

      return rankBetween(null, first?.rank ?? null)
    }
    const last = await tx.page.findFirst({
      where,
      orderBy: { rank: 'desc' },
      select: { rank: true },
    })

    return rankBetween(last?.rank ?? null, null)
  }
  const before = 'before' in placement
  const anchor = await tx.page.findFirst({
    where: { AND: [where, { id: before ? placement.before : placement.after }] },
    select: { rank: true },
  })
  if (anchor === null) {
    return null
  }
  const other = await tx.page.findFirst({
    where: { ...where, rank: before ? { lt: anchor.rank } : { gt: anchor.rank } },
    orderBy: { rank: before ? 'desc' : 'asc' },
    select: { rank: true },
  })

  return before
    ? rankBetween(other?.rank ?? null, anchor.rank)
    : rankBetween(anchor.rank, other?.rank ?? null)
}
