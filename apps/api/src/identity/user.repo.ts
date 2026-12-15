// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { avatarOf } from './user-ref.js'
import type { AvatarColumns } from './user-ref.js'
import type {
  AccountIdentity,
  StatusCounts,
  UserChange,
  UserChangeResult,
  UserFilter,
  SignInAccount,
  UserListItem,
  UserRecord,
  UserStatus,
} from './user.types.js'
import { AuthzRepo } from '../authz/authz.repo.js'
import type { Db } from '../authz/authz.repo.js'
import { PrismaService } from '../database/prisma.service.js'

const SELECTION = {
  id: true,
  email: true,
  displayName: true,
  status: true,
} as const

const LIST_SELECTION = {
  ...SELECTION,
  firstName: true,
  lastName: true,
  jobTitle: true,
  avatarColor: true,
  avatarKind: true,
  avatarPreset: true,
  avatarVersion: true,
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

type ListRow = {
  passwordCredential: { userId: string } | null
  externalIdentities: { provider: 'gitlab' }[]
  invitations: UserListItem['openLink'][]
} & AvatarColumns &
  Omit<UserListItem, 'signInProviders' | 'openLink' | 'isInstanceAdmin' | 'avatarColor' | 'avatar'>

const toListItem = (
  {
    passwordCredential,
    externalIdentities,
    invitations,
    avatarKind,
    avatarPreset,
    avatarVersion,
    ...user
  }: ListRow,
  admins: ReadonlySet<string>,
): UserListItem => ({
  ...user,
  avatarColor: user.avatarColor as UserListItem['avatarColor'],
  avatar: avatarOf({ avatarKind, avatarColor: user.avatarColor, avatarPreset, avatarVersion }),
  isInstanceAdmin: admins.has(user.id),
  signInProviders: [
    ...(passwordCredential === null ? [] : (['local'] as const)),
    ...(externalIdentities.length > 0 ? (['gitlab'] as const) : []),
  ],
  openLink: invitations[0] ?? null,
})

/** Refus interne qui défait la transaction : l'instance resterait sans administrateur actif. */
class LastAdminError extends Error {}

type CoreRecord = Omit<UserRecord, 'isInstanceAdmin'>

/** Seules les personnes se listent et se désignent : un compte de service et un invité ont leur propre dépôt. */
const PERSON = { kind: 'person' } as const

/** Les comptes qui se connectent : les personnes et les invités, jamais un compte de service. */
const SIGN_IN = { kind: { in: ['person', 'guest'] as ('person' | 'guest')[] } }

/**
 * Comptes (les personnes). L'indicateur `isInstanceAdmin` n'est pas une colonne lue : il est dérivé du rôle
 * d'administrateur de l'instance, accordé au compte ou à l'un de ses groupes.
 */
@Injectable()
export class UserRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthzRepo,
  ) {}

  async findById(id: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findFirst({
      where: { id, ...PERSON },
      select: SELECTION,
    })

    return user === null ? null : this.withFlag(user)
  }

  /** L'adresse est comparée telle que stockée : l'appelant la passe en minuscules. */
  async findByEmail(email: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findFirst({
      where: { email, ...PERSON },
      select: SELECTION,
    })

    return user === null ? null : this.withFlag(user)
  }

  /**
   * Le compte qui se connecte ou porte la session : une personne ou un invité. Réservé à la connexion, aux gardes et
   * aux identifiants du compte ; tout le reste ne connaît que les personnes (`findById`).
   */
  async findSignInById(id: string): Promise<SignInAccount | null> {
    const user = await this.prisma.user.findFirst({
      where: { id, ...SIGN_IN },
      select: { ...SELECTION, kind: true },
    })

    return user === null ? null : this.withSignInKind(user)
  }

  /** Même lecture par l'adresse (en minuscules), pour l'étape du mot de passe. */
  async findSignInByEmail(email: string): Promise<SignInAccount | null> {
    const user = await this.prisma.user.findFirst({
      where: { email, ...SIGN_IN },
      select: { ...SELECTION, kind: true },
    })

    return user === null ? null : this.withSignInKind(user)
  }

  /** Vrai quand au moins un administrateur d'instance est actif. */
  hasActiveInstanceAdmin(): Promise<boolean> {
    return this.authz.hasActiveInstanceAdmin()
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

    const [user] = result

    return user === undefined ? null : this.withFlag(user)
  }

  /** Comptes filtrés, les plus récents d'abord ; méthodes de connexion et lien ouvert chargés en une requête par relation. */
  async list(filter: UserFilter): Promise<UserListItem[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        ...PERSON,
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

    const admins = await this.authz.instanceAdminIdsAmong(rows.map((row) => row.id))

    return rows.map((row) => toListItem(row, admins))
  }

  async findListItem(id: string): Promise<UserListItem | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, ...PERSON },
      select: LIST_SELECTION,
    })
    if (row === null) {
      return null
    }

    return toListItem(row, await this.authz.instanceAdminIdsAmong([id]))
  }

  async countByStatus(): Promise<StatusCounts> {
    const groups = await this.prisma.user.groupBy({
      by: ['status'],
      where: PERSON,
      _count: { _all: true },
    })
    const counts: StatusCounts = { invited: 0, active: 0, deactivated: 0 }
    for (const group of groups) {
      counts[group.status] = group._count._all
    }

    return counts
  }

  /**
   * Identité d'affichage des comptes donnés, comptes de service compris : un auteur d'événement peut en être un. L'adresse
   * d'un compte de service est vide, elle n'existe que pour satisfaire l'unicité.
   */
  async findByIds(ids: readonly string[]): Promise<AccountIdentity[]> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, displayName: true, email: true, kind: true },
    })

    return rows.map((row) => ({ ...row, email: row.kind === 'person' ? row.email : '' }))
  }

  /** Comptes actifs dont le nom ou l'adresse contient le texte, au plus `limit`, par nom : identité minimale seulement. */
  async searchActive(
    text: string,
    limit: number,
  ): Promise<
    { id: string; displayName: string; email: string; jobTitle: string | null; avatar: AvatarRef }[]
  > {
    const rows = await this.prisma.user.findMany({
      where: {
        ...PERSON,
        status: 'active',
        OR: [
          { email: { contains: text, mode: 'insensitive' } },
          { displayName: { contains: text, mode: 'insensitive' } },
        ],
      },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      take: limit,
      select: {
        id: true,
        displayName: true,
        email: true,
        jobTitle: true,
        avatarKind: true,
        avatarColor: true,
        avatarPreset: true,
        avatarVersion: true,
      },
    })

    return rows.map(({ avatarKind, avatarColor, avatarPreset, avatarVersion, ...person }) => ({
      ...person,
      avatar: avatarOf({ avatarKind, avatarColor, avatarPreset, avatarVersion }),
    }))
  }

  /**
   * Applique un changement d'état en refusant ce qui laisserait l'instance sans administrateur actif.
   * Les changements de ce genre sont sérialisés par un verrou de transaction (administrateurs actifs, par
   * accord direct ou par groupe) : deux changements simultanés ne peuvent pas retirer le dernier à eux deux.
   * Le contrôle se fait après le changement, dans la même transaction, qui est défaite s'il échoue.
   */
  async changeAccess(id: string, change: UserChange): Promise<UserChangeResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.authz.lockInstanceAdmins(tx)
        const target = await tx.user.findFirst({ where: { id, ...PERSON }, select: SELECTION })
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
        const wasAdmin =
          target.status === 'active' && (await this.authz.instanceAdminIdsAmong([id], tx)).has(id)
        if ('status' in change) {
          await tx.user.update({ where: { id }, data: { status: change.status } })
        } else if (change.isInstanceAdmin) {
          await this.authz.grantInstanceAdmin(tx, id, null)
        } else {
          await this.authz.revokeInstanceAdmin(tx, id)
        }
        if (wasAdmin && (await this.authz.countActiveInstanceAdmins(tx)) === 0) {
          throw new LastAdminError()
        }
        const user = await tx.user.findUniqueOrThrow({ where: { id }, select: SELECTION })

        return { kind: 'changed', user: await this.withFlag(user, tx) }
      })
    } catch (error) {
      if (error instanceof LastAdminError) {
        return { kind: 'last_admin' }
      }
      throw error
    }
  }

  /** Un invité n'est jamais administrateur : son indicateur reste faux sans lecture des accords. */
  private async withSignInKind(
    user: CoreRecord & { kind: 'person' | 'service_account' | 'guest' },
  ): Promise<SignInAccount> {
    const { kind, ...core } = user
    if (kind === 'guest') {
      return { ...core, isInstanceAdmin: false, kind }
    }

    return { ...(await this.withFlag(core)), kind: 'person' }
  }

  private async withFlag(user: CoreRecord, db?: Db): Promise<UserRecord> {
    const admins = await this.authz.instanceAdminIdsAmong([user.id], db)

    return { ...user, isInstanceAdmin: admins.has(user.id) }
  }
}
