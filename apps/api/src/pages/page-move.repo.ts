// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { rankFor } from './page-rank.repo.js'
import {
  editableBy,
  isInSubtree,
  lockSpaceTree,
  recomputeRestrictors,
  revokeHiddenGuestShares,
  visibleTo,
} from './page-sql.repo.js'
import type { PagePlacement, RestrictionKind } from './page.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/** Les listes de restriction d'une page du sous-arbre déplacé, telles qu'elles pèseront dans l'espace de destination. */
export type MovedRestrictions = { pageId: string; view: string[]; edit: string[] }

export type MoveSpec = {
  /** L'espace de destination : celui de la page pour un déplacement dans son espace. */
  spaceId: string
  /** Le compte qui déplace, pour juger ce qu'il lit et peut supprimer dans le sous-arbre qui quitte son espace. */
  callerId: string
  /**
   * Pour un changement d'espace : rend les pages dont une restriction propre ne liste personne qui lise l'espace de
   * destination ; appelée sous les verrous, avant toute écriture.
   */
  validateRestrictions?: (rows: MovedRestrictions[]) => Promise<string[]>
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
  /** Le sous-arbre qui change d'espace garde une page que l'appelant ne lit pas ou ne peut pas supprimer. */
  | { kind: 'protected' }
  | { kind: 'restriction_unreadable'; pageIds: string[] }

/** Les restrictions héritées d'une page que sa nouvelle position ne porte plus. */
const lostFrom = (inherited: readonly string[], kept: readonly string[]): boolean =>
  inherited.some((id) => !kept.includes(id))

/**
 * Déplacement d'une page dans son espace ou vers un autre, sous le verrou de l'arbre (des deux arbres, dans l'ordre
 * des identifiants) : contrôle du cycle et du parent, perte de restrictions héritées, rang parmi les nouvelles sœurs,
 * puis recalcul des restrictions du sous-arbre. Un changement d'espace emporte tout le sous-arbre, avec ses pièces
 * jointes, ses commentaires, ses versions, ses relations et ses références, qui tiennent à l'identifiant des pages.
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
      const crossing = spec.spaceId !== found.spaceId
      for (const spaceId of crossing ? [found.spaceId, spec.spaceId].sort() : [found.spaceId]) {
        await lockSpaceTree(tx, spaceId)
      }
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
        (parent === null || parent.spaceId !== spec.spaceId || parent.archivedAt !== null)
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
      if (crossing) {
        const refusal = await this.refuseCrossing(
          tx,
          pageId,
          spec,
          parent?.viewRestrictors ?? [],
          parent?.editRestrictors ?? [],
        )
        if (refusal !== null) {
          return refusal
        }
      }
      const rank = await rankFor(tx, spec.spaceId, spec.parentId, pageId, spec.placement)
      if (rank === null) {
        return { kind: 'invalid' }
      }
      await tx.page.update({ where: { id: pageId }, data: { parentId: spec.parentId, rank } })
      if (crossing) {
        await tx.$executeRaw`
          UPDATE "page" SET "space_id" = ${spec.spaceId}::uuid WHERE "id" IN (
            WITH RECURSIVE sub AS (
              SELECT p."id" FROM "page" p WHERE p."id" = ${pageId}::uuid
              UNION ALL
              SELECT c."id" FROM "page" c JOIN sub ON c."parent_id" = sub."id"
            ) SELECT "id" FROM sub)`
      }
      await recomputeRestrictors(tx, pageId)
      await revokeHiddenGuestShares(tx, pageId)

      return { kind: 'moved', released }
    })
  }

  /**
   * Ce qui s'oppose à ce qu'un sous-arbre quitte son espace : une page que l'appelant ne lit pas ou ne peut pas
   * supprimer, ou une restriction propre qui ne listerait personne qui lise l'espace de destination.
   */
  private async refuseCrossing(
    tx: Prisma.TransactionClient,
    pageId: string,
    spec: MoveSpec,
    parentView: readonly string[],
    parentEdit: readonly string[],
  ): Promise<MoveResult | null> {
    const [guarded] = await tx.$queryRaw<{ blocked: boolean }[]>`
      WITH RECURSIVE sub AS (
        SELECT p."id", p."view_restrictors", p."edit_restrictors" FROM "page" p WHERE p."id" = ${pageId}::uuid
        UNION ALL
        SELECT c."id", c."view_restrictors", c."edit_restrictors" FROM "page" c
        JOIN sub ON c."parent_id" = sub."id" WHERE c."archived_at" IS NULL
      )
      SELECT EXISTS (
        SELECT 1 FROM sub WHERE NOT ${visibleTo('sub', spec.callerId)} OR NOT ${editableBy('sub', spec.callerId)}
      ) AS blocked`
    if (guarded?.blocked === true) {
      return { kind: 'protected' }
    }
    if (spec.validateRestrictions === undefined) {
      return null
    }
    const rows = await tx.$queryRaw<
      { id: string; viewRestrictors: string[]; editRestrictors: string[] }[]
    >`
      WITH RECURSIVE sub AS (
        SELECT p."id", p."view_restrictors", p."edit_restrictors" FROM "page" p WHERE p."id" = ${pageId}::uuid
        UNION ALL
        SELECT c."id", c."view_restrictors", c."edit_restrictors" FROM "page" c
        JOIN sub ON c."parent_id" = sub."id" WHERE c."archived_at" IS NULL
      )
      SELECT sub."id", sub."view_restrictors" AS "viewRestrictors", sub."edit_restrictors" AS "editRestrictors" FROM sub`
    const inside = new Set(rows.map((row) => row.id))
    // Seules comptent les restrictions posées dans le sous-arbre : celles des anciens ancêtres ne le suivent pas.
    const moved = rows.flatMap((row): MovedRestrictions[] => {
      const view = row.viewRestrictors.filter((id) => inside.has(id))
      const edit = row.editRestrictors.filter((id) => inside.has(id))

      return view.length + edit.length === 0
        ? []
        : [
            {
              pageId: row.id,
              view: view.length === 0 ? [] : [...parentView, ...view],
              edit: edit.length === 0 ? [] : [...parentEdit, ...edit],
            },
          ]
    })
    const unreadable = await spec.validateRestrictions(moved)

    return unreadable.length > 0 ? { kind: 'restriction_unreadable', pageIds: unreadable } : null
  }
}
