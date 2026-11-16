// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type {
  StatusCounts,
  UserChange,
  UserChangeResult,
  UserFilter,
  UserListItem,
  UserRecord,
  UserStatus,
} from './user.types.js'
import { PrismaService } from '../database/prisma.service.js'

const SELECTION = {
  id: true,
  email: true,
  displayName: true,
  status: true,
  isInstanceAdmin: true,
} as const

const LIST_SELECTION = {
  ...SELECTION,
  createdAt: true,
  lastSignInAt: true,
  passwordCredential: { select: { userId: true } },
  externalIdentities: { select: { provider: true } },
  invitations: {
    where: { acceptedAt: null, revokedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, purpose: true, expiresAt: true },
  },
} as const

const toListItem = ({
  passwordCredential,
  externalIdentities,
  invitations,
  ...user
}: {
  passwordCredential: { userId: string } | null
  externalIdentities: { provider: 'gitlab' }[]
  invitations: UserListItem['openLink'][]
} & Omit<UserListItem, 'signInProviders' | 'openLink'>): UserListItem => ({
  ...user,
  signInProviders: [
    ...(passwordCredential === null ? [] : (['local'] as const)),
    ...(externalIdentities.length > 0 ? (['gitlab'] as const) : []),
  ],
  openLink: invitations[0] ?? null,
})

@Injectable()
export class UserRepo {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id }, select: SELECTION })
  }

  /** L'adresse est comparée telle que stockée : l'appelant la passe en minuscules. */
  findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email }, select: SELECTION })
  }

  /** Vrai quand au moins un administrateur d'instance est actif. */
  async hasActiveInstanceAdmin(): Promise<boolean> {
    const count = await this.prisma.user.count({
      where: { isInstanceAdmin: true, status: 'active' },
    })

    return count > 0
  }

  async touchLastSignIn(id: string, at: Date): Promise<void> {
    await this.prisma.user.updateMany({ where: { id }, data: { lastSignInAt: at } })
  }

  async updateStatus(id: string, status: UserStatus): Promise<UserRecord | null> {
    const result = await this.prisma.user.updateManyAndReturn({
      where: { id },
      data: { status },
      select: SELECTION,
    })

    return result[0] ?? null
  }

  /** Comptes filtrés, les plus récents d'abord ; méthodes de connexion et lien ouvert chargés en une requête par relation. */
  async list(filter: UserFilter): Promise<UserListItem[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        ...(filter.status === undefined ? {} : { status: filter.status }),
        ...(filter.q === undefined
          ? {}
          : {
              OR: [
                { email: { contains: filter.q, mode: 'insensitive' } },
                { displayName: { contains: filter.q, mode: 'insensitive' } },
              ],
            }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: LIST_SELECTION,
    })

    return rows.map(toListItem)
  }

  async findListItem(id: string): Promise<UserListItem | null> {
    const row = await this.prisma.user.findUnique({ where: { id }, select: LIST_SELECTION })

    return row === null ? null : toListItem(row)
  }

  async countByStatus(): Promise<StatusCounts> {
    const groups = await this.prisma.user.groupBy({ by: ['status'], _count: { _all: true } })
    const counts: StatusCounts = { invited: 0, active: 0, deactivated: 0 }
    for (const group of groups) {
      counts[group.status] = group._count._all
    }

    return counts
  }

  findByIds(ids: readonly string[]): Promise<{ id: string; displayName: string; email: string }[]> {
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, displayName: true, email: true },
    })
  }

  /**
   * Applique un changement d'état en refusant ce qui laisserait l'instance sans administrateur actif.
   * Les administrateurs actifs sont verrouillés pour la durée du contrôle : deux changements
   * simultanés ne peuvent pas retirer le dernier à eux deux.
   */
  changeAccess(id: string, change: UserChange): Promise<UserChangeResult> {
    return this.prisma.$transaction(async (tx) => {
      const admins = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "user" WHERE is_instance_admin AND status = 'active' FOR UPDATE`
      const target = await tx.user.findUnique({ where: { id }, select: SELECTION })
      if (target === null) {
        return { kind: 'not_found' }
      }
      if ('status' in change) {
        const expected = change.status === 'active' ? 'deactivated' : 'active'
        if (target.status !== expected) {
          return { kind: 'wrong_state' }
        }
      } else if (change.isInstanceAdmin && target.status !== 'active') {
        return { kind: 'wrong_state' }
      }
      const losesAdmin =
        target.isInstanceAdmin &&
        target.status === 'active' &&
        ('status' in change ? change.status === 'deactivated' : !change.isInstanceAdmin)
      if (losesAdmin && admins.length <= 1) {
        return { kind: 'last_admin' }
      }
      const user = await tx.user.update({ where: { id }, data: change, select: SELECTION })

      return { kind: 'changed', user }
    })
  }
}
