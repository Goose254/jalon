// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { NewSavedFilter, SavedFilterChange } from './filter.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import type { IssueFilter } from '../issues/issue-filter.js'

const SELECT = {
  id: true,
  name: true,
  projectId: true,
  query: true,
  shared: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
  owner: { select: { id: true, displayName: true } },
} as const

/** Ligne de la base d'un filtre enregistré. */
export type SavedFilterRow = {
  id: string
  name: string
  projectId: string | null
  query: IssueFilter
  shared: boolean
  ownerId: string
  createdAt: Date
  updatedAt: Date
  owner: { id: string; displayName: string }
}

const FILTERS_LISTED_MAX = 200

const toRow = (row: Omit<SavedFilterRow, 'query'> & { query: unknown }): SavedFilterRow => ({
  ...row,
  query: row.query as IssueFilter,
})

/** Filtres enregistrés. Aucune lecture ne dépasse les projets `readable` que l'appelant passe. */
@Injectable()
export class SavedFilterRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ceux de `userId` (sur tous les projets, ou sur un projet lisible) et ceux que les projets lisibles partagent. Avec
   * `projectId`, seuls les filtres de ce projet et les filtres de `userId` sur tous les projets.
   */
  async list(
    userId: string,
    readable: readonly string[],
    projectId: string | undefined,
  ): Promise<SavedFilterRow[]> {
    const scope: Prisma.SavedFilterWhereInput =
      projectId === undefined ? {} : { OR: [{ projectId }, { projectId: null }] }
    const rows = await this.prisma.savedFilter.findMany({
      where: { AND: [scope, this.visible(userId, readable)] },
      select: SELECT,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: FILTERS_LISTED_MAX,
    })

    return rows.map(toRow)
  }

  /** Le filtre `id` s'il est visible de `userId` : le sien, ou un filtre partagé d'un projet lisible. */
  async findVisible(
    userId: string,
    readable: readonly string[],
    id: string,
  ): Promise<SavedFilterRow | null> {
    const row = await this.prisma.savedFilter.findFirst({
      where: { id, ...this.visible(userId, readable) },
      select: SELECT,
    })

    return row === null ? null : toRow(row)
  }

  /** Ceux des filtres `ids` visibles de `userId`, dans un ordre quelconque ; les autres sont absents. */
  async findManyVisible(
    userId: string,
    readable: readonly string[],
    ids: readonly string[],
  ): Promise<SavedFilterRow[]> {
    const rows = await this.prisma.savedFilter.findMany({
      where: { AND: [{ id: { in: [...ids] } }, this.visible(userId, readable)] },
      select: SELECT,
    })

    return rows.map(toRow)
  }

  countOwned(ownerId: string): Promise<number> {
    return this.prisma.savedFilter.count({ where: { ownerId } })
  }

  async create(input: NewSavedFilter): Promise<SavedFilterRow> {
    return toRow(
      await this.prisma.savedFilter.create({
        data: { ...input, query: input.query as Prisma.InputJsonObject },
        select: SELECT,
      }),
    )
  }

  async update(id: string, change: SavedFilterChange): Promise<SavedFilterRow | null> {
    const updated = await this.prisma.savedFilter.updateMany({
      where: { id },
      data: {
        ...(change.name === undefined ? {} : { name: change.name }),
        ...(change.shared === undefined ? {} : { shared: change.shared }),
        ...(change.query === undefined ? {} : { query: change.query as Prisma.InputJsonObject }),
      },
    })
    if (updated.count === 0) {
      return null
    }
    const row = await this.prisma.savedFilter.findUnique({ where: { id }, select: SELECT })

    return row === null ? null : toRow(row)
  }

  async remove(id: string): Promise<boolean> {
    const removed = await this.prisma.savedFilter.deleteMany({ where: { id } })

    return removed.count > 0
  }

  private visible(userId: string, readable: readonly string[]): Prisma.SavedFilterWhereInput {
    return {
      OR: [
        { ownerId: userId, projectId: null },
        { ownerId: userId, projectId: { in: [...readable] } },
        { shared: true, projectId: { in: [...readable] } },
      ],
    }
  }
}
