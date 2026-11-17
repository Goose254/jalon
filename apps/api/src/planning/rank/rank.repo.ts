// -- Imports internes --
import { rankBetween } from './rank-key.js'
import type { Prisma } from '../../database/generated/client.js'
import { RejectedError } from '../../issues/issue-structure.repo.js'

/** Où mettre un ticket : juste avant ou juste après un autre, ou en haut ou en bas (d'une colonne quand `scope` en donne une). */
export type Placement = { before: string } | { after: string } | { at: 'top' | 'bottom' }

export type PlacementScope = { statusId?: string }

/** La dernière clé du projet, ou `null` quand aucun ticket n'a de rang. */
export const lastRank = async (
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<string | null> => {
  const row = await tx.issue.findFirst({
    where: { projectId, rank: { gt: '' } },
    orderBy: { rank: 'desc' },
    select: { rank: true },
  })

  return row?.rank ?? null
}

/** Le rang d'un nouveau ticket : après tous les autres. À appeler sous le verrou du projet. */
export const nextRank = async (tx: Prisma.TransactionClient, projectId: string): Promise<string> =>
  rankBetween(await lastRank(tx, projectId), null)

/**
 * Donne un rang aux tickets du projet qui n'en ont pas (insérés sans passer par la création de l'API), dans l'ordre
 * des numéros et après les autres.
 */
const rankUnranked = async (tx: Prisma.TransactionClient, projectId: string): Promise<void> => {
  const blank = await tx.issue.findMany({
    where: { projectId, rank: '' },
    orderBy: { number: 'asc' },
    select: { id: true },
  })
  let last = blank.length === 0 ? null : await lastRank(tx, projectId)
  for (const { id } of blank) {
    last = rankBetween(last, null)
    await tx.issue.updateMany({ where: { id }, data: { rank: last } })
  }
}

const neighbour = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  selfId: string,
  rank: string,
  side: 'before' | 'after',
): Promise<string | null> => {
  const row = await tx.issue.findFirst({
    where: {
      projectId,
      id: { not: selfId },
      rank: side === 'before' ? { lt: rank, gt: '' } : { gt: rank },
    },
    orderBy: { rank: side === 'before' ? 'desc' : 'asc' },
    select: { rank: true },
  })

  return row?.rank ?? null
}

/** Le ticket de repère et le côté où se placer ; `null` quand le projet n'a aucun autre ticket (dans la portée). */
const anchorOf = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  selfId: string,
  placement: Placement,
  scope: PlacementScope,
): Promise<{ rank: string; side: 'before' | 'after' } | null> => {
  if ('at' in placement) {
    const top = placement.at === 'top'
    const edge = async (inScope: boolean): Promise<string | null> =>
      (
        await tx.issue.findFirst({
          where: {
            projectId,
            id: { not: selfId },
            rank: { gt: '' },
            ...(inScope && scope.statusId !== undefined ? { statusId: scope.statusId } : {}),
          },
          orderBy: { rank: top ? 'asc' : 'desc' },
          select: { rank: true },
        })
      )?.rank ?? null
    const rank = (await edge(true)) ?? (await edge(false))

    return rank === null ? null : { rank, side: top ? 'before' : 'after' }
  }
  const anchorId = 'before' in placement ? placement.before : placement.after
  const anchor = await tx.issue.findFirst({
    where: { id: anchorId, projectId },
    select: { id: true, rank: true },
  })
  if (anchor === null || anchor.id === selfId) {
    throw new RejectedError('unknown_anchor')
  }

  return { rank: anchor.rank, side: 'before' in placement ? 'before' : 'after' }
}

/**
 * La clé qui place le ticket `selfId` selon `placement`. À appeler sous le verrou du projet : les voisines lues ici ne
 * changent plus avant la fin de la transaction, donc deux écritures ne peuvent pas produire la même clé.
 */
export const placeRank = async (
  tx: Prisma.TransactionClient,
  projectId: string,
  selfId: string,
  placement: Placement,
  scope: PlacementScope = {},
): Promise<string> => {
  await rankUnranked(tx, projectId)
  const anchor = await anchorOf(tx, projectId, selfId, placement, scope)
  if (anchor === null) {
    return rankBetween(null, null)
  }
  const other = await neighbour(tx, projectId, selfId, anchor.rank, anchor.side)

  return anchor.side === 'before'
    ? rankBetween(other, anchor.rank)
    : rankBetween(anchor.rank, other)
}
