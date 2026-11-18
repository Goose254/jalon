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

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/** Résultats des créations faites avec une clé d'idempotence, par jeton. */
@Injectable()
export class IdempotencyRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Réserve la clé ; `null` quand elle l'est déjà (la ligne existante se lit avec `find`). */
  async reserve(tokenId: string, key: string, requestHash: string): Promise<string | null> {
    try {
      const row = await this.prisma.apiIdempotency.create({
        data: { tokenId, key, requestHash },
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

  find(tokenId: string, key: string): Promise<StoredRequest | null> {
    return this.prisma.apiIdempotency.findUnique({
      where: { tokenId_key: { tokenId, key } },
      select: { id: true, requestHash: true, status: true, response: true, createdAt: true },
    })
  }

  async complete(id: string, status: number, response: object): Promise<void> {
    await this.prisma.apiIdempotency.update({
      where: { id },
      data: { status, response: response as Prisma.InputJsonValue },
    })
  }

  /** Libère une réservation dont la requête a échoué : la même clé peut resservir. */
  async release(id: string): Promise<void> {
    await this.prisma.apiIdempotency.deleteMany({ where: { id } })
  }

  /** Oublie les lignes du jeton réservées avant `cutoff`. */
  async purge(tokenId: string, cutoff: Date): Promise<void> {
    await this.prisma.apiIdempotency.deleteMany({ where: { tokenId, createdAt: { lt: cutoff } } })
  }
}
