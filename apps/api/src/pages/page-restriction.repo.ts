// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { lockSpaceTree, recomputeRestrictors, revokeHiddenGuestShares } from './page-sql.repo.js'
import type {
  PageRestrictions,
  PrincipalRef,
  RestrictionKind,
  RestrictionPrincipal,
} from './page.types.js'
import { PrismaService } from '../database/prisma.service.js'

export type SetRestrictionResult =
  /** `revokedGuestShares` : les partages d'invité que la restriction de lecture a révoqués. */
  | { kind: 'set'; revokedGuestShares: string[] }
  | { kind: 'not_found' }
  | { kind: 'unknown_principal' }
  /** Aucun compte actif ne figure sur la liste, directement ou par un groupe. */
  | { kind: 'empty' }
  /** L'auteur d'une restriction de lecture ne figure pas sur la liste. */
  | { kind: 'lockout' }

/** Listes de restriction d'une page : lecture, remplacement et levée, avec le recalcul des racines du sous-arbre. */
@Injectable()
export class PageRestrictionRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les listes propres de la page (nulles quand elle n'en porte pas) et les pages dont elle hérite. */
  async read(pageId: string): Promise<PageRestrictions | null> {
    const page = await this.prisma.page.findUnique({
      where: { id: pageId },
      select: { viewRestrictors: true, editRestrictors: true, restrictions: true },
    })
    if (page === null) {
      return null
    }
    // Un compte de service ne figure jamais sur une restriction : il n'est pas admis à l'écriture, et une ligne éventuelle est ignorée.
    const rows = page.restrictions.filter((row) => row.principalType !== 'service_account')
    const userIds = rows.filter((row) => row.principalType === 'user').map((row) => row.principalId)
    const groupIds = rows
      .filter((row) => row.principalType === 'group')
      .map((row) => row.principalId)
    const inheritedIds = [...page.viewRestrictors, ...page.editRestrictors].filter(
      (id) => id !== pageId,
    )
    const [users, groups, inherited] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, displayName: true, status: true },
      }),
      this.prisma.group.findMany({
        where: { id: { in: groupIds } },
        select: { id: true, name: true },
      }),
      this.prisma.page.findMany({
        where: { id: { in: inheritedIds } },
        select: { id: true, title: true },
      }),
    ])
    const userById = new Map(users.map((user) => [user.id, user]))
    const groupById = new Map(groups.map((group) => [group.id, group]))
    const titleById = new Map(inherited.map((row) => [row.id, row]))
    const named = (kind: RestrictionKind): RestrictionPrincipal[] | null => {
      const own = rows.filter((row) => row.kind === kind)

      return own.length === 0
        ? null
        : own
            .map((row): RestrictionPrincipal => {
              const user = userById.get(row.principalId)
              const group = groupById.get(row.principalId)

              return {
                type: row.principalType === 'group' ? 'group' : 'user',
                id: row.principalId,
                name: user?.displayName ?? group?.name ?? '',
                active: row.principalType === 'group' || user?.status === 'active',
              }
            })
            .sort(
              (a, b) =>
                Number(a.type === 'group') - Number(b.type === 'group') ||
                a.name.localeCompare(b.name),
            )
    }
    const from = (ids: readonly string[]): { id: string; title: string }[] =>
      ids
        .filter((id) => id !== pageId)
        .flatMap((id) => {
          const row = titleById.get(id)

          return row === undefined ? [] : [row]
        })

    return {
      view: { own: named('view'), inheritedFrom: from(page.viewRestrictors) },
      edit: { own: named('edit'), inheritedFrom: from(page.editRestrictors) },
    }
  }

  /**
   * Remplace la liste du genre donné. Sous le verrou de l'arbre : les principaux existent, au moins un compte actif
   * y figure (directement ou par un groupe), et pour une restriction de lecture l'auteur y figure aussi.
   */
  set(
    pageId: string,
    kind: RestrictionKind,
    principals: readonly PrincipalRef[],
    actorId: string,
  ): Promise<SetRestrictionResult> {
    return this.prisma.$transaction(async (tx): Promise<SetRestrictionResult> => {
      const page = await tx.page.findUnique({ where: { id: pageId }, select: { spaceId: true } })
      if (page === null) {
        return { kind: 'not_found' }
      }
      await lockSpaceTree(tx, page.spaceId)
      const userIds = principals.filter((p) => p.type === 'user').map((p) => p.id)
      const groupIds = principals.filter((p) => p.type === 'group').map((p) => p.id)
      const users = await tx.user.findMany({
        where: { id: { in: userIds }, kind: 'person' },
        select: { id: true, status: true },
      })
      const groups = await tx.group.count({ where: { id: { in: groupIds } } })
      const members = await tx.groupMember.findMany({
        where: { groupId: { in: groupIds }, user: { status: 'active' } },
        select: { userId: true },
      })
      const actorGroups = await tx.groupMember.findMany({
        where: { userId: actorId, groupId: { in: groupIds } },
        select: { groupId: true },
      })
      if (users.length !== userIds.length || groups !== groupIds.length) {
        return { kind: 'unknown_principal' }
      }
      const active = new Set([
        ...users.filter((user) => user.status === 'active').map((user) => user.id),
        ...members.map((member) => member.userId),
      ])
      if (active.size === 0) {
        return { kind: 'empty' }
      }
      if (kind === 'view' && !userIds.includes(actorId) && actorGroups.length === 0) {
        return { kind: 'lockout' }
      }
      await tx.pageRestriction.deleteMany({ where: { pageId, kind } })
      await tx.pageRestriction.createMany({
        data: principals.map((p) => ({ pageId, kind, principalType: p.type, principalId: p.id })),
        skipDuplicates: true,
      })
      await recomputeRestrictors(tx, pageId)

      return { kind: 'set', revokedGuestShares: await revokeHiddenGuestShares(tx, pageId) }
    })
  }

  /** Lève la restriction propre du genre donné ; renvoie `false` quand la page n'existe pas ou n'en portait pas. */
  clear(pageId: string, kind: RestrictionKind): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const page = await tx.page.findUnique({ where: { id: pageId }, select: { spaceId: true } })
      if (page === null) {
        return false
      }
      await lockSpaceTree(tx, page.spaceId)
      const result = await tx.pageRestriction.deleteMany({ where: { pageId, kind } })
      if (result.count > 0) {
        await recomputeRestrictors(tx, pageId)
      }

      return result.count > 0
    })
  }
}
