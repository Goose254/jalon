// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { OAuthClientRecord } from './oauth.types.js'
import { PrismaService } from '../database/prisma.service.js'

const SELECTION = {
  id: true,
  clientId: true,
  name: true,
  redirectUris: true,
  refreshAllowed: true,
  createdAt: true,
} as const

export type NewOAuthClient = {
  clientId: string
  name: string | null
  redirectUris: string[]
  refreshAllowed: boolean
}

/** Clients OAuth inscrits. */
@Injectable()
export class OAuthClientRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Inscrit le client. Au plafond, le plus ancien client qui n'a jamais servi ni ouvert de connexion laisse sa place :
   * personne ne peut tenir le plafond en inscrivant des clients qui ne servent pas. `null` quand tous ont déjà servi.
   * Le compte, le remplacement et l'écriture forment une transaction.
   */
  create(input: NewOAuthClient, cap: number): Promise<OAuthClientRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      if ((await tx.oAuthClient.count()) >= cap) {
        const oldest = await tx.oAuthClient.findFirst({
          where: { lastUsedAt: null, connections: { none: {} } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true },
        })
        if (oldest === null) {
          return null
        }
        await tx.oAuthClient.deleteMany({
          where: { id: oldest.id, lastUsedAt: null, connections: { none: {} } },
        })
      }

      return tx.oAuthClient.create({ data: input, select: SELECTION })
    })
  }

  findByClientId(clientId: string): Promise<OAuthClientRecord | null> {
    return this.prisma.oAuthClient.findUnique({ where: { clientId }, select: SELECTION })
  }

  /** Note que le client a servi ; un client qui sert n'est pas purgé. */
  async touch(id: string, at: Date): Promise<void> {
    await this.prisma.oAuthClient.updateMany({ where: { id }, data: { lastUsedAt: at } })
  }
}
