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

/** Ce que la liste résume d'un compte : accords et jetons. */
type Summary = Pick<
  ServiceAccountView,
  'grantCount' | 'activeTokenCount' | 'nextTokenExpiry' | 'lastUsedAt'
>

const EMPTY_SUMMARY: Summary = {
  grantCount: 0,
  activeTokenCount: 0,
  nextTokenExpiry: null,
  lastUsedAt: null,
}

const toView = (row: Row, summary: Summary): ServiceAccountView => ({
  id: row.id,
  name: row.displayName,
  description: row.serviceAccount?.description ?? '',
  active: row.status === 'active',
  createdAt: row.createdAt,
  createdBy: row.serviceAccount?.createdBy ?? null,
  ...summary,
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
    const summaries = await this.summaries(rows.map((row) => row.id))

    return rows.map((row) => toView(row, summaries.get(row.id) ?? EMPTY_SUMMARY))
  }

  async find(id: string): Promise<ServiceAccountView | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, kind: 'service_account' },
      select: SELECTION,
    })
    if (row === null) {
      return null
    }

    return toView(row, (await this.summaries([id])).get(id) ?? EMPTY_SUMMARY)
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

  /** Accords et jetons de tous les comptes demandés, en trois lectures groupées quel que soit leur nombre. */
  private async summaries(ids: readonly string[]): Promise<Map<string, Summary>> {
    const accountIds = [...ids]
    const [grants, active, used] = await Promise.all([
      this.prisma.roleBinding.groupBy({
        by: ['principalId'],
        where: { principalType: 'service_account', principalId: { in: accountIds } },
        _count: { _all: true },
      }),
      this.prisma.apiToken.groupBy({
        by: ['serviceAccountId'],
        where: {
          serviceAccountId: { in: accountIds },
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        _count: { _all: true },
        _min: { expiresAt: true },
      }),
      this.prisma.apiToken.groupBy({
        by: ['serviceAccountId'],
        where: { serviceAccountId: { in: accountIds } },
        _max: { lastUsedAt: true },
      }),
    ])
    const summaries = new Map<string, Summary>()
    const of = (id: string): Summary => {
      const found = summaries.get(id) ?? { ...EMPTY_SUMMARY }
      summaries.set(id, found)

      return found
    }
    for (const group of grants) {
      of(group.principalId).grantCount = group._count._all
    }
    for (const group of active) {
      const summary = of(group.serviceAccountId)
      summary.activeTokenCount = group._count._all
      summary.nextTokenExpiry = group._min.expiresAt
    }
    for (const group of used) {
      of(group.serviceAccountId).lastUsedAt = group._max.lastUsedAt
    }

    return summaries
  }
}
