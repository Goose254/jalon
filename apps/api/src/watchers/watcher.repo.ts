// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { WatcherView } from './watcher.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'

/**
 * Ajoute des observateurs au ticket dans la transaction en cours ; ceux qui le sont déjà, les valeurs nulles et les
 * comptes de service (qui ne reçoivent aucune notification) sont ignorés.
 */
export const addWatchers = async (
  tx: Prisma.TransactionClient,
  issueId: string,
  userIds: readonly (string | null)[],
): Promise<void> => {
  const candidates = [...new Set(userIds.filter((id): id is string => id !== null))]
  const persons = await tx.user.findMany({
    where: { id: { in: candidates }, kind: 'person' },
    select: { id: true },
  })
  const ids = persons.map((person) => person.id)
  if (ids.length > 0) {
    await tx.issueWatcher.createMany({
      data: ids.map((userId) => ({ issueId, userId })),
      skipDuplicates: true,
    })
  }
}

/** Observateurs d'un ticket. */
@Injectable()
export class WatcherRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Du plus ancien observateur au plus récent. */
  async list(issueId: string): Promise<WatcherView[]> {
    const rows = await this.prisma.issueWatcher.findMany({
      where: { issueId },
      select: { user: { select: USER_REF_SELECT } },
      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    })

    return rows.map(({ user }) => {
      const { id, displayName, avatar } = toUserRef(user)

      return { id, displayName, avatar }
    })
  }

  async add(issueId: string, userId: string): Promise<void> {
    await this.prisma.issueWatcher.createMany({
      data: [{ issueId, userId }],
      skipDuplicates: true,
    })
  }

  async remove(issueId: string, userId: string): Promise<void> {
    await this.prisma.issueWatcher.deleteMany({ where: { issueId, userId } })
  }
}
