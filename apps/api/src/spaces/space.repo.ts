// -- Imports bibliothèques --
import { SPACE_ADMIN_ROLE } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { NewSpace, SpaceAdminRow, SpaceChange, SpaceRow } from './space.types.js'
import { PrismaService } from '../database/prisma.service.js'

const SELECTION = {
  id: true,
  key: true,
  name: true,
  description: true,
  projectId: true,
  archivedAt: true,
  createdAt: true,
} as const

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/** Où chercher les espaces lisibles : les projets dont la base de connaissances se lit, et les espaces autonomes. */
export type ReadableSpaces = { projectIds: readonly string[]; spaceIds: readonly string[] }

@Injectable()
export class SpaceRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée l'espace autonome et accorde `space-admin` à son créateur, dans une seule transaction ; `null` quand la clé existe. */
  async createWithAdmin(input: NewSpace, creatorId: string): Promise<SpaceRow | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const space = await tx.space.create({
          data: {
            key: input.key,
            name: input.name,
            description: input.description ?? '',
            createdById: creatorId,
          },
          select: SELECTION,
        })
        const role = await tx.role.findUniqueOrThrow({
          where: { slug: SPACE_ADMIN_ROLE },
          select: { id: true },
        })
        await tx.roleBinding.create({
          data: {
            principalType: 'user',
            principalId: creatorId,
            roleId: role.id,
            scopeType: 'space',
            scopeId: space.id,
            grantedById: creatorId,
          },
        })

        return space
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  /** Espaces des listes `readable` seulement : le filtre de visibilité est ici, l'appelant ne le contourne pas. */
  listReadable(readable: ReadableSpaces, archived: boolean | undefined): Promise<SpaceRow[]> {
    return this.prisma.space.findMany({
      where: {
        OR: [
          { projectId: { in: [...readable.projectIds] } },
          { projectId: null, id: { in: [...readable.spaceIds] } },
        ],
        ...(archived === undefined ? {} : { archivedAt: archived ? { not: null } : null }),
      },
      select: SELECTION,
      orderBy: [{ key: 'asc' }],
    })
  }

  /** Un espace par identifiant ; l'appelant a déjà établi que le compte le lit. */
  findRow(id: string): Promise<SpaceRow | null> {
    return this.prisma.space.findUnique({ where: { id }, select: SELECTION })
  }

  /** Applique les changements de réglages ; `null` quand l'espace n'existe plus. */
  async update(id: string, change: SpaceChange): Promise<SpaceRow | null> {
    const result = await this.prisma.space.updateMany({ where: { id }, data: change })

    return result.count === 0 ? null : this.findRow(id)
  }

  /** Archive ou restaure ; renvoie `false` quand l'état demandé est déjà celui de l'espace. */
  async setArchived(id: string, archived: boolean): Promise<boolean> {
    const result = await this.prisma.space.updateMany({
      where: { id, archivedAt: archived ? null : { not: null } },
      data: { archivedAt: archived ? new Date() : null },
    })

    return result.count > 0
  }

  /** Tous les espaces pour l'administration de l'instance : identité, effectif (celui du projet pour sa base de connaissances), nombre de pages. */
  async listForAdministration(): Promise<SpaceAdminRow[]> {
    const [spaces, principals, pages] = await Promise.all([
      this.prisma.space.findMany({
        select: { id: true, key: true, name: true, projectId: true, archivedAt: true },
        orderBy: [{ key: 'asc' }],
      }),
      this.prisma.roleBinding.groupBy({
        by: ['scopeId', 'principalId'],
        where: { scopeType: { in: ['space', 'project'] } },
      }),
      this.prisma.page.groupBy({ by: ['spaceId'], _count: { _all: true } }),
    ])
    const members = new Map<string, number>()
    for (const { scopeId } of principals) {
      if (scopeId !== null) {
        members.set(scopeId, (members.get(scopeId) ?? 0) + 1)
      }
    }
    const counts = new Map(pages.map((row) => [row.spaceId, row._count._all]))

    return spaces.map((space) => ({
      ...space,
      memberCount: members.get(space.projectId ?? space.id) ?? 0,
      pageCount: counts.get(space.id) ?? 0,
    }))
  }

  exists(id: string): Promise<boolean> {
    return this.prisma.space.count({ where: { id } }).then((count) => count > 0)
  }
}
