// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { Prisma } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'

export type StoredRequest = {
  id: string
  requestHash: string
  status: number | null
  response: Prisma.JsonValue
  createdAt: Date
}

/** À qui une clé appartient : un jeton de compte de service, ou une connexion d'assistant. */
export type IdempotencyOwner = { tokenId: string } | { connectionId: string }

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

const SELECTION = {
  id: true,
  requestHash: true,
  status: true,
  response: true,
  createdAt: true,
} as const

/** Résultats des créations faites avec une clé d'idempotence, par jeton ou par connexion. */
@Injectable()
export class IdempotencyRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Réserve la clé ; `null` quand elle l'est déjà (la ligne existante se lit avec `find`). */
  async reserve(owner: IdempotencyOwner, key: string, requestHash: string): Promise<string | null> {
    try {
      const row =
        'tokenId' in owner
          ? await this.prisma.apiIdempotency.create({
              data: { tokenId: owner.tokenId, key, requestHash },
              select: { id: true },
            })
          : await this.prisma.oAuthIdempotency.create({
              data: { connectionId: owner.connectionId, key, requestHash },
              select: { id: true },
            })

      return row.id
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  find(owner: IdempotencyOwner, key: string): Promise<StoredRequest | null> {
    return 'tokenId' in owner
      ? this.prisma.apiIdempotency.findUnique({
          where: { tokenId_key: { tokenId: owner.tokenId, key } },
          select: SELECTION,
        })
      : this.prisma.oAuthIdempotency.findUnique({
          where: { connectionId_key: { connectionId: owner.connectionId, key } },
          select: SELECTION,
        })
  }

  async complete(
    owner: IdempotencyOwner,
    id: string,
    status: number,
    response: object,
  ): Promise<void> {
    const data = { status, response: response as Prisma.InputJsonValue }
    if ('tokenId' in owner) {
      await this.prisma.apiIdempotency.update({ where: { id }, data })
    } else {
      await this.prisma.oAuthIdempotency.update({ where: { id }, data })
    }
  }

  /** Libère une réservation dont la requête a échoué : la même clé peut resservir. */
  async release(owner: IdempotencyOwner, id: string): Promise<void> {
    if ('tokenId' in owner) {
      await this.prisma.apiIdempotency.deleteMany({ where: { id } })
    } else {
      await this.prisma.oAuthIdempotency.deleteMany({ where: { id } })
    }
  }

  /** Oublie les lignes du jeton ou de la connexion réservées avant `cutoff`. */
  async purge(owner: IdempotencyOwner, cutoff: Date): Promise<void> {
    if ('tokenId' in owner) {
      await this.prisma.apiIdempotency.deleteMany({
        where: { tokenId: owner.tokenId, createdAt: { lt: cutoff } },
      })
    } else {
      await this.prisma.oAuthIdempotency.deleteMany({
        where: { connectionId: owner.connectionId, createdAt: { lt: cutoff } },
      })
    }
  }
}
