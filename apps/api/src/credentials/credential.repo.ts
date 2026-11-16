// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { RecoveryCodeRow, TotpRow } from './credential.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Accès aux secrets d'un compte : mot de passe, authentificateur, codes de secours (les clés d'accès : PasskeyRepo). */
@Injectable()
export class CredentialRepo {
  constructor(private readonly prisma: PrismaService) {}

  async findPasswordHash(userId: string): Promise<string | null> {
    const row = await this.prisma.passwordCredential.findUnique({ where: { userId } })

    return row?.hash ?? null
  }

  async savePasswordHash(userId: string, hash: string): Promise<void> {
    await this.prisma.passwordCredential.upsert({
      where: { userId },
      create: { userId, hash },
      update: { hash, changedAt: new Date() },
    })
  }

  /**
   * Réinitialisation : nouveau mot de passe et suppression de l'authentificateur, des clés d'accès et des
   * codes de secours dans une même transaction. Un compte ne reste jamais avec un mot de passe neuf et
   * un ancien second facteur, ni l'inverse.
   */
  async replaceAllForReset(userId: string, hash: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.passwordCredential.upsert({
        where: { userId },
        create: { userId, hash },
        update: { hash, changedAt: new Date() },
      }),
      this.prisma.totpCredential.deleteMany({ where: { userId } }),
      this.prisma.webauthnCredential.deleteMany({ where: { userId } }),
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
    ])
  }

  findTotp(userId: string): Promise<TotpRow | null> {
    return this.prisma.totpCredential.findUnique({
      where: { userId },
      select: { secretEncrypted: true, confirmedAt: true, lastAcceptedStep: true },
    })
  }

  /** Enregistre un secret non confirmé ; un secret précédent est remplacé. */
  async saveUnconfirmedTotp(userId: string, secretEncrypted: string): Promise<void> {
    await this.prisma.totpCredential.upsert({
      where: { userId },
      create: { userId, secretEncrypted },
      update: { secretEncrypted, confirmedAt: null, lastAcceptedStep: null },
    })
  }

  /** Confirme le secret en y enregistrant le pas du premier code accepté. */
  async confirmTotp(userId: string, step: number): Promise<void> {
    await this.prisma.totpCredential.update({
      where: { userId },
      data: { confirmedAt: new Date(), lastAcceptedStep: step },
    })
  }

  /** Pose un authentificateur confirmé à la place de l'actuel, sans passer par un état non confirmé. */
  async replaceTotp(userId: string, secretEncrypted: string, step: number): Promise<void> {
    await this.prisma.totpCredential.upsert({
      where: { userId },
      create: { userId, secretEncrypted, confirmedAt: new Date(), lastAcceptedStep: step },
      update: { secretEncrypted, confirmedAt: new Date(), lastAcceptedStep: step },
    })
  }

  /**
   * Retire l'authentificateur. Le compte est verrouillé le temps du contrôle : il ne perd jamais son
   * dernier second facteur, même sous deux retraits simultanés (clé d'accès ou authentificateur).
   */
  removeTotp(userId: string): Promise<'removed' | 'not_found' | 'last_factor'> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`
      const totp = await tx.totpCredential.findUnique({ where: { userId } })
      if (totp === null || totp.confirmedAt === null) {
        return 'not_found'
      }
      if ((await tx.webauthnCredential.count({ where: { userId } })) === 0) {
        return 'last_factor'
      }
      await tx.totpCredential.delete({ where: { userId } })

      return 'removed'
    })
  }

  /** Retient le pas de temps accepté ; faux quand un pas égal ou plus récent l'a déjà été (rejeu). */
  async acceptTotpStep(userId: string, step: number): Promise<boolean> {
    const result = await this.prisma.totpCredential.updateMany({
      where: {
        userId,
        confirmedAt: { not: null },
        OR: [{ lastAcceptedStep: null }, { lastAcceptedStep: { lt: step } }],
      },
      data: { lastAcceptedStep: step },
    })

    return result.count === 1
  }

  /** Remplace tous les codes de secours du compte par les empreintes données. */
  async replaceRecoveryCodes(userId: string, hashes: readonly string[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
      this.prisma.recoveryCode.createMany({ data: hashes.map((hash) => ({ userId, hash })) }),
    ])
  }

  listUnusedRecoveryCodes(userId: string): Promise<RecoveryCodeRow[]> {
    return this.prisma.recoveryCode.findMany({
      where: { userId, usedAt: null },
      select: { id: true, hash: true },
    })
  }

  /** Marque le code utilisé ; faux s'il l'était déjà (deux requêtes simultanées). */
  async markRecoveryCodeUsed(id: string): Promise<boolean> {
    const result = await this.prisma.recoveryCode.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    })

    return result.count === 1
  }
}
