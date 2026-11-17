// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { rankFor } from './page-rank.repo.js'
import { isInSubtree, lockSpaceTree, recomputeRestrictors } from './page-sql.repo.js'
import type { PagePlacement, RestrictionKind } from './page.types.js'
import { PrismaService } from '../database/prisma.service.js'

export type MoveSpec = {
  /** Le nouveau parent ; `null` pour la racine de l'espace. */
  parentId: string | null
  placement: PagePlacement
  /** Accepte que le déplacement retire des restrictions héritées des anciens ancêtres. */
  releaseInherited: boolean
}

export type MoveResult =
  /** `released` : les genres de restriction héritée que le déplacement a levés. */
  | { kind: 'moved'; released: RestrictionKind[] }
  | { kind: 'not_found' }
  | { kind: 'invalid' }
  | { kind: 'cycle' }
  | { kind: 'restriction_lost'; kinds: RestrictionKind[] }

/** Les restrictions héritées d'une page que sa nouvelle position ne porte plus. */
const lostFrom = (inherited: readonly string[], kept: readonly string[]): boolean =>
  inherited.some((id) => !kept.includes(id))

/**
 * Déplacement d'une page dans son espace, sous le verrou de l'arbre : contrôle du cycle et du parent, perte
 * de restrictions héritées, rang parmi les nouvelles sœurs, puis recalcul des restrictions du sous-arbre.
 */
@Injectable()
export class PageMoveRepo {
  constructor(private readonly prisma: PrismaService) {}

  move(pageId: string, spec: MoveSpec): Promise<MoveResult> {
    return this.prisma.$transaction(async (tx): Promise<MoveResult> => {
      const found = await tx.page.findUnique({ where: { id: pageId }, select: { spaceId: true } })
      if (found === null) {
        return { kind: 'not_found' }
      }
      await lockSpaceTree(tx, found.spaceId)
      const page = await tx.page.findUnique({
        where: { id: pageId },
        select: { spaceId: true, archivedAt: true, viewRestrictors: true, editRestrictors: true },
      })
      if (page === null || page.archivedAt !== null) {
        return { kind: 'not_found' }
      }
      const parent =
        spec.parentId === null
          ? null
          : await tx.page.findUnique({
              where: { id: spec.parentId },
              select: {
                spaceId: true,
                archivedAt: true,
                viewRestrictors: true,
                editRestrictors: true,
              },
            })
      if (
        spec.parentId !== null &&
        (parent === null || parent.spaceId !== page.spaceId || parent.archivedAt !== null)
      ) {
        return { kind: 'invalid' }
      }
      if (spec.parentId !== null && (await isInSubtree(tx, pageId, spec.parentId))) {
        return { kind: 'cycle' }
      }
      const released: RestrictionKind[] = []
      if (
        lostFrom(
          page.viewRestrictors.filter((id) => id !== pageId),
          parent?.viewRestrictors ?? [],
        )
      ) {
        released.push('view')
      }
      if (
        lostFrom(
          page.editRestrictors.filter((id) => id !== pageId),
          parent?.editRestrictors ?? [],
        )
      ) {
        released.push('edit')
      }
      if (released.length > 0 && !spec.releaseInherited) {
        return { kind: 'restriction_lost', kinds: released }
      }
      const rank = await rankFor(tx, page.spaceId, spec.parentId, pageId, spec.placement)
      if (rank === null) {
        return { kind: 'invalid' }
      }
      await tx.page.update({ where: { id: pageId }, data: { parentId: spec.parentId, rank } })
      await recomputeRestrictors(tx, pageId)

      return { kind: 'moved', released }
    })
  }
}
