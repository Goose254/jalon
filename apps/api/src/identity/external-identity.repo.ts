// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { UserRecord } from './user.types.js'
import { AuthzRepo } from '../authz/authz.repo.js'
import { PrismaService } from '../database/prisma.service.js'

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
        user: { select: { id: true, email: true, displayName: true, status: true } },
      },
    })
    if (row === null) {
      return null
    }
    const admins = await this.authz.instanceAdminIdsAmong([row.user.id])

    return { ...row.user, isInstanceAdmin: admins.has(row.user.id) }
  }
}
