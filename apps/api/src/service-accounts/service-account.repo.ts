// -- Imports bibliothèques --
import { randomUUID } from 'node:crypto'

import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ServiceAccountView } from './service-account.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Domaine réservé (RFC 2606) : l'adresse d'un compte de service n'existe que pour l'unicité de la colonne. */
const ADDRESS_DOMAIN = 'service-accounts.invalid'

const SELECTION = {
  id: true,
  displayName: true,
  status: true,
  createdAt: true,
  serviceAccount: {
    select: {
      description: true,
      createdBy: { select: { id: true, displayName: true } },
    },
  },
} as const

type Row = {
  id: string
  displayName: string
  status: 'invited' | 'active' | 'deactivated'
  createdAt: Date
  serviceAccount: {
    description: string
    createdBy: { id: string; displayName: string } | null
  } | null
}

const toView = (row: Row, activeTokenCount: number): ServiceAccountView => ({
  id: row.id,
  name: row.displayName,
  description: row.serviceAccount?.description ?? '',
  active: row.status === 'active',
  createdAt: row.createdAt,
  createdBy: row.serviceAccount?.createdBy ?? null,
  activeTokenCount,
})

/** Comptes de service : une ligne de "user" (nom, état, clé des auteurs) et sa ligne "service_account". */
@Injectable()
export class ServiceAccountRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ServiceAccountView[]> {
    const rows = await this.prisma.user.findMany({
      where: { kind: 'service_account' },
      select: SELECTION,
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
    })
    const counts = await this.activeTokenCounts(rows.map((row) => row.id))

    return rows.map((row) => toView(row, counts.get(row.id) ?? 0))
  }

  async find(id: string): Promise<ServiceAccountView | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, kind: 'service_account' },
      select: SELECTION,
    })
    if (row === null) {
      return null
    }

    return toView(row, (await this.activeTokenCounts([id])).get(id) ?? 0)
  }

  /** Crée le compte et sa ligne de service dans une transaction. */
  async create(input: { name: string; description: string; createdById: string }): Promise<string> {
    const user = await this.prisma.user.create({
      data: {
        email: `sa-${randomUUID()}@${ADDRESS_DOMAIN}`,
        displayName: input.name,
        status: 'active',
        kind: 'service_account',
        serviceAccount: {
          create: { description: input.description, createdById: input.createdById },
        },
      },
      select: { id: true },
    })

    return user.id
  }

  /** Change le nom, la description ou les deux ; `false` quand le compte n'existe pas. */
  async update(id: string, change: { name?: string; description?: string }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.user.count({ where: { id, kind: 'service_account' } })
      if (found === 0) {
        return false
      }
      if (change.name !== undefined) {
        await tx.user.update({ where: { id }, data: { displayName: change.name } })
      }
      if (change.description !== undefined) {
        await tx.serviceAccount.update({ where: { id }, data: { description: change.description } })
      }

      return true
    })
  }

  /** Active ou désactive ; `false` quand le compte n'existe pas ou est déjà dans cet état. */
  async setActive(id: string, active: boolean): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where: { id, kind: 'service_account', status: active ? 'deactivated' : 'active' },
      data: { status: active ? 'active' : 'deactivated' },
    })

    return result.count > 0
  }

  /** Supprime le compte ; ses jetons, ses clés d'idempotence et ses accords partent avec lui. */
  async delete(id: string): Promise<boolean> {
    const result = await this.prisma.user.deleteMany({ where: { id, kind: 'service_account' } })

    return result.count > 0
  }

  private async activeTokenCounts(ids: readonly string[]): Promise<Map<string, number>> {
    const groups = await this.prisma.apiToken.groupBy({
      by: ['serviceAccountId'],
      where: { serviceAccountId: { in: [...ids] }, revokedAt: null, expiresAt: { gt: new Date() } },
      _count: { _all: true },
    })

    return new Map(groups.map((group) => [group.serviceAccountId, group._count._all]))
  }
}
