// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { NewPasskey, PasskeyRemoval, PasskeyRow } from './passkey.types.js'
import { PrismaService } from '../database/prisma.service.js'

type Stored = {
  id: string
  userId: string
  credentialId: string
  publicKey: Uint8Array
  counter: bigint
  transports: string[]
  name: string
  createdAt: Date
  lastUsedAt: Date | null
}

const toRow = (stored: Stored): PasskeyRow => ({ ...stored, counter: Number(stored.counter) })

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/** Accès aux clés d'accès (WebAuthn) des comptes. L'identifiant de clé est unique sur toute l'instance. */
@Injectable()
export class PasskeyRepo {
  constructor(private readonly prisma: PrismaService) {}

  async listByUser(userId: string): Promise<PasskeyRow[]> {
    const rows = await this.prisma.webauthnCredential.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    })

    return rows.map(toRow)
  }

  /** Renomme une clé du compte ; `false` quand elle n'est pas la sienne. */
  async rename(userId: string, id: string, name: string): Promise<boolean> {
    const result = await this.prisma.webauthnCredential.updateMany({
      where: { id, userId },
      data: { name },
    })

    return result.count > 0
  }

  countByUser(userId: string): Promise<number> {
    return this.prisma.webauthnCredential.count({ where: { userId } })
  }

  async findByCredentialId(credentialId: string): Promise<PasskeyRow | null> {
    const row = await this.prisma.webauthnCredential.findUnique({ where: { credentialId } })

    return row === null ? null : toRow(row)
  }

  /** Enregistre la clé ; `null` quand l'identifiant existe déjà (sur n'importe quel compte). */
  async create(input: NewPasskey): Promise<PasskeyRow | null> {
    try {
      const row = await this.prisma.webauthnCredential.create({
        data: {
          userId: input.userId,
          credentialId: input.credentialId,
          publicKey: new Uint8Array(input.publicKey),
          counter: BigInt(input.counter),
          transports: input.transports,
          name: input.name,
        },
      })

      return toRow(row)
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  /**
   * Retient le compteur de signature et la date d'usage. Faux quand le compteur ne progresse pas
   * (rejeu simultané) ; un authentificateur qui ne compte pas reste à zéro et est accepté.
   */
  async advanceCounter(id: string, counter: number): Promise<boolean> {
    const result = await this.prisma.webauthnCredential.updateMany({
      where: { id, counter: counter === 0 ? 0n : { lt: BigInt(counter) } },
      data: { counter: BigInt(counter), lastUsedAt: new Date() },
    })

    return result.count === 1
  }

  /**
   * Supprime la clé de ce compte. Le compte est verrouillé le temps du contrôle : deux suppressions
   * simultanées ne peuvent pas retirer le dernier second facteur à elles deux.
   */
  remove(userId: string, id: string): Promise<PasskeyRemoval> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`
      const target = await tx.webauthnCredential.findFirst({ where: { id, userId } })
      if (target === null) {
        return 'not_found'
      }
      const others = await tx.webauthnCredential.count({ where: { userId, id: { not: id } } })
      const totp = await tx.totpCredential.findUnique({ where: { userId } })
      if (others === 0 && (totp === null || totp.confirmedAt === null)) {
        return 'last_factor'
      }
      await tx.webauthnCredential.delete({ where: { id } })

      return 'removed'
    })
  }
}
