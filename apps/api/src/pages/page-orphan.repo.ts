// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Une page vivante qui porte une restriction de lecture, avec la liste des pages dont la restriction pèse sur elle. */
export type RestrictedPage = {
  id: string
  spaceId: string
  projectId: string | null
  restrictors: string[]
}

/** Une page orpheline telle que l'administrateur la voit : sans titre ni contenu. */
export type OrphanRow = { pageId: string; spaceId: string; spaceKey: string; since: Date }

/** Lectures et écritures des pages orphelines, et de ce qu'il faut pour les repérer. */
@Injectable()
export class PageOrphanRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les pages vivantes qui portent elles-mêmes une restriction de lecture. */
  async restrictedPages(): Promise<RestrictedPage[]> {
    const rows = await this.prisma.page.findMany({
      where: { archivedAt: null, restrictions: { some: { kind: 'view' } } },
      select: {
        id: true,
        spaceId: true,
        viewRestrictors: true,
        space: { select: { projectId: true } },
      },
    })

    return rows.map((row) => ({
      id: row.id,
      spaceId: row.spaceId,
      projectId: row.space.projectId,
      restrictors: row.viewRestrictors,
    }))
  }

  /** Pour chaque page, les comptes de sa liste du genre donné (lecture par défaut), groupes développés ; les comptes inactifs y figurent encore. */
  async viewLists(
    pageIds: readonly string[],
    kind: 'view' | 'edit' = 'view',
  ): Promise<Map<string, Set<string>>> {
    const rows = await this.prisma.pageRestriction.findMany({
      where: { kind, pageId: { in: [...pageIds] } },
      select: { pageId: true, principalType: true, principalId: true },
    })
    const groupIds = rows
      .filter((row) => row.principalType === 'group')
      .map((row) => row.principalId)
    const members = await this.prisma.groupMember.findMany({
      where: { groupId: { in: groupIds } },
      select: { groupId: true, userId: true },
    })
    const lists = new Map<string, Set<string>>()
    for (const row of rows) {
      const list = lists.get(row.pageId) ?? new Set<string>()
      if (row.principalType === 'user') {
        list.add(row.principalId)
      } else {
        members
          .filter((member) => member.groupId === row.principalId)
          .forEach((member) => list.add(member.userId))
      }
      lists.set(row.pageId, list)
    }

    return lists
  }

  /** Les pages déjà signalées, avec la date du signalement. */
  async current(): Promise<Map<string, Date>> {
    const rows = await this.prisma.pageOrphan.findMany({ select: { pageId: true, since: true } })

    return new Map(rows.map((row) => [row.pageId, row.since]))
  }

  /** Signale `flag` (une page déjà signalée garde sa date) et lève le signalement de `clear`. */
  async apply(flag: readonly string[], clear: readonly string[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.pageOrphan.createMany({
        data: flag.map((pageId) => ({ pageId })),
        skipDuplicates: true,
      }),
      this.prisma.pageOrphan.deleteMany({ where: { pageId: { in: [...clear] } } }),
    ])
  }

  /** Les pages orphelines, de la plus ancienne à la plus récente. */
  async list(): Promise<OrphanRow[]> {
    const rows = await this.prisma.pageOrphan.findMany({
      orderBy: [{ since: 'asc' }, { pageId: 'asc' }],
      select: {
        pageId: true,
        since: true,
        page: { select: { spaceId: true, space: { select: { key: true } } } },
      },
    })

    return rows.map((row) => ({
      pageId: row.pageId,
      spaceId: row.page.spaceId,
      spaceKey: row.page.space.key,
      since: row.since,
    }))
  }

  async isOrphan(pageId: string): Promise<boolean> {
    return (await this.prisma.pageOrphan.count({ where: { pageId } })) > 0
  }
}
