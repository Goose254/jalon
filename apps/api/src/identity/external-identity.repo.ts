// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { UserRecord } from './user.types.js'
import { AuthzRepo } from '../authz/authz.repo.js'
import { PrismaService } from '../database/prisma.service.js'

/** Issue d'un rattachement : fait, identité déjà prise par un compte, compte déjà rattaché au fournisseur, ou compte inapte. */
export type LinkResult = 'linked' | 'taken' | 'already_linked' | 'not_active'

/** L'identité d'un compte chez un fournisseur : de quoi l'afficher, rien qui permette de s'en servir. */
export type LinkedIdentity = { username: string; createdAt: Date }

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

@Injectable()
export class ExternalIdentityRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthzRepo,
  ) {}

  /** Le compte rattaché à cette identité du fournisseur, ou `null` quand elle est inconnue. */
  async findUser(provider: 'gitlab', subject: string): Promise<UserRecord | null> {
    const row = await this.prisma.externalIdentity.findUnique({
      where: { provider_subject: { provider, subject } },
      select: {
        user: { select: { id: true, email: true, displayName: true, status: true, kind: true } },
      },
    })
    // Seule une personne se connecte par le fournisseur : une identité rattachée à un autre compte ne compte pas.
    if (row === null || row.user.kind !== 'person') {
      return null
    }
    const { kind: _kind, ...user } = row.user
    const admins = await this.authz.instanceAdminIdsAmong([user.id])

    return { ...user, isInstanceAdmin: admins.has(user.id) }
  }

  /** L'identité du compte chez ce fournisseur, ou `null` quand il n'en a pas. */
  async findOf(userId: string, provider: 'gitlab'): Promise<LinkedIdentity | null> {
    return this.prisma.externalIdentity.findFirst({
      where: { userId, provider },
      select: { username: true, createdAt: true },
    })
  }

  /** Vrai quand ce compte est rattaché à cette identité précise du fournisseur. */
  async holds(userId: string, provider: 'gitlab', subject: string): Promise<boolean> {
    return (await this.prisma.externalIdentity.count({ where: { userId, provider, subject } })) > 0
  }

  /**
   * Rattache l'identité à un compte actif de personne : au plus une identité par fournisseur et par compte, et
   * une identité déjà rattachée à un compte ne passe jamais à un autre. Un verrou par compte et fournisseur
   * serialise deux rattachements simultanés.
   */
  async link(
    userId: string,
    provider: 'gitlab',
    subject: string,
    username: string,
  ): Promise<LinkResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`identity_link:${userId}:${provider}`}::text, 0))`
        const user = await tx.user.findFirst({
          where: { id: userId, kind: 'person', status: 'active' },
          select: { id: true },
        })
        if (user === null) {
          return 'not_active'
        }
        if ((await tx.externalIdentity.count({ where: { userId, provider } })) > 0) {
          return 'already_linked'
        }
        if ((await tx.externalIdentity.count({ where: { provider, subject } })) > 0) {
          return 'taken'
        }
        await tx.externalIdentity.create({ data: { userId, provider, subject, username } })

        return 'linked'
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'taken'
      }
      throw error
    }
  }

  /** Détache l'identité du compte ; faux quand il n'en avait pas. */
  async unlink(userId: string, provider: 'gitlab'): Promise<boolean> {
    const removed = await this.prisma.externalIdentity.deleteMany({ where: { userId, provider } })

    return removed.count > 0
  }
}
