// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'
import { avatarOf } from '../identity/user-ref.js'

export type PersonRow = { id: string; displayName: string; avatar: AvatarRef }

/** Comptes qui ont, ou peuvent avoir, un accord sur un projet. */
@Injectable()
export class ProjectPeopleRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Comptes actifs qui portent un accord du projet, directement ou par un groupe. Ce n'est qu'un ensemble de
   * candidats : seule l'évaluation des droits dit qui lit vraiment le projet (un rôle peut ne pas porter la clé).
   */
  async granteesOf(projectId: string): Promise<PersonRow[]> {
    const bindings = await this.prisma.roleBinding.findMany({
      where: { scopeType: 'project', scopeId: projectId },
      select: { principalType: true, principalId: true },
    })
    const userIds = bindings.filter((b) => b.principalType === 'user').map((b) => b.principalId)
    const groupIds = bindings.filter((b) => b.principalType === 'group').map((b) => b.principalId)
    if (userIds.length === 0 && groupIds.length === 0) {
      return []
    }

    const rows = await this.prisma.user.findMany({
      where: {
        status: 'active',
        kind: 'person',
        OR: [
          { id: { in: userIds } },
          { groupMemberships: { some: { groupId: { in: groupIds } } } },
        ],
      },
      select: {
        id: true,
        displayName: true,
        avatarKind: true,
        avatarColor: true,
        avatarPreset: true,
        avatarVersion: true,
      },
    })

    return rows.map(({ id, displayName, ...columns }) => ({
      id,
      displayName,
      avatar: avatarOf(columns),
    }))
  }
}
