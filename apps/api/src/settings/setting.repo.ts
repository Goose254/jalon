// -- Imports bibliothèques --
import type { Language } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { SettingRow } from './settings.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/** Réglage interne de l'installation : date de fin, jeton, invitation de l'administrateur en cours. */
export const SETUP_COMPLETED_KEY = 'setup.completedAt'
export const SETUP_TOKEN_KEY = 'setup.token'
export const SETUP_ADMIN_KEY = 'setup.adminInvitation'

/** Clé du verrou consultatif qui sérialise la création de l'administrateur de l'installation. */
const SETUP_LOCK_KEY = 4_242_003

/** Écriture d'une ligne : une valeur JSON, un secret chiffré, ou la suppression de la ligne. */
export type RowWrite =
  { key: string; remove: true } | { key: string; value: unknown } | { key: string; sealed: string }

const toRow = (row: {
  key: string
  value: unknown
  sealed: string | null
  updatedAt: Date
}): SettingRow => ({
  key: row.key,
  value: row.value,
  sealed: row.sealed,
  updatedAt: row.updatedAt,
})

const asJson = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue

/** Accès à la table des réglages : le seul endroit qui la lit ou l'écrit. */
@Injectable()
export class SettingRepo {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<SettingRow[]> {
    return (await this.prisma.instanceSetting.findMany()).map(toRow)
  }

  async find(key: string): Promise<SettingRow | null> {
    const row = await this.prisma.instanceSetting.findUnique({ where: { key } })

    return row === null ? null : toRow(row)
  }

  /** Applique toutes les écritures ou aucune. */
  async apply(writes: readonly RowWrite[], actorId: string | null, at: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      for (const write of writes) {
        if ('remove' in write) {
          await tx.instanceSetting.deleteMany({ where: { key: write.key } })
          continue
        }
        const data =
          'sealed' in write
            ? { sealed: write.sealed, value: Prisma.DbNull }
            : { value: asJson(write.value), sealed: null }
        await tx.instanceSetting.upsert({
          where: { key: write.key },
          create: { key: write.key, ...data, updatedAt: at, updatedById: actorId },
          update: { ...data, updatedAt: at, updatedById: actorId },
        })
      }
    })
  }

  /** Écrit une ligne seulement si elle n'existe pas ; vrai quand c'est cette écriture qui l'a posée. */
  async createIfAbsent(key: string, value: unknown, at: Date): Promise<boolean> {
    const result = await this.prisma.instanceSetting.createMany({
      data: [{ key, value: asJson(value), updatedAt: at }],
      skipDuplicates: true,
    })

    return result.count === 1
  }

  async remove(key: string): Promise<void> {
    await this.prisma.instanceSetting.deleteMany({ where: { key } })
  }

  /**
   * Pose la fin de l'installation dans la transaction qui active un administrateur, et brûle le jeton. Une invitation
   * d'installation perd quand l'installation est déjà finie (faux : l'activation est annulée) ; toute autre invitation
   * d'administrateur laisse l'installation telle qu'elle est.
   */
  async claimSetupCompletion(
    tx: Prisma.TransactionClient,
    invitationId: string,
    at: Date,
  ): Promise<boolean> {
    const pending = await tx.instanceSetting.findUnique({ where: { key: SETUP_ADMIN_KEY } })
    const isSetupInvitation =
      typeof pending?.value === 'object' &&
      pending.value !== null &&
      'invitationId' in pending.value &&
      pending.value.invitationId === invitationId
    const claimed = await tx.instanceSetting.createMany({
      data: [{ key: SETUP_COMPLETED_KEY, value: at.toISOString(), updatedAt: at }],
      skipDuplicates: true,
    })
    if (isSetupInvitation && claimed.count === 0) {
      return false
    }
    if (claimed.count === 1) {
      await tx.instanceSetting.deleteMany({ where: { key: SETUP_TOKEN_KEY } })
      // L'invitation d'installation d'un autre parcours ne doit plus pouvoir activer un second administrateur.
      if (
        !isSetupInvitation &&
        pending !== null &&
        typeof pending.value === 'object' &&
        pending.value !== null &&
        'invitationId' in pending.value
      ) {
        await tx.invitation.updateMany({
          where: { id: String(pending.value.invitationId), acceptedAt: null, revokedAt: null },
          data: { revokedAt: at },
        })
      }
    }

    return true
  }

  /**
   * Remplace l'invitation de l'administrateur de l'installation : sérialisé par un verrou, l'invitation et le compte
   * invité précédents sont révoqués, puis le nouveau compte invité, son invitation et la mention de celle-ci sont
   * écrits. Refuse (faux) si l'installation est finie ou si l'adresse est celle d'un compte déjà actif.
   */
  async replaceSetupAdministrator(input: {
    email: string
    displayName: string
    language: Language
    tokenHash: string
    expiresAt: Date
    at: Date
  }): Promise<{ invitationId: string; userId: string } | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SETUP_LOCK_KEY})`
      if ((await tx.instanceSetting.findUnique({ where: { key: SETUP_COMPLETED_KEY } })) !== null) {
        return null
      }
      const previous = await tx.instanceSetting.findUnique({ where: { key: SETUP_ADMIN_KEY } })
      const previousUserId =
        typeof previous?.value === 'object' && previous.value !== null && 'userId' in previous.value
          ? String(previous.value.userId)
          : null
      if (previousUserId !== null) {
        await tx.invitation.updateMany({
          where: { userId: previousUserId, acceptedAt: null, revokedAt: null },
          data: { revokedAt: input.at },
        })
        await tx.user.deleteMany({ where: { id: previousUserId, status: 'invited' } })
      }
      const existing = await tx.user.findUnique({ where: { email: input.email } })
      if (existing !== null) {
        return null
      }
      const user = await tx.user.create({
        data: { email: input.email, displayName: input.displayName, language: input.language },
      })
      const invitation = await tx.invitation.create({
        data: {
          userId: user.id,
          email: input.email,
          tokenHash: input.tokenHash,
          purpose: 'invite',
          grantsAdmin: true,
          invitedById: null,
          expiresAt: input.expiresAt,
        },
      })
      const value = asJson({ invitationId: invitation.id, userId: user.id })
      await tx.instanceSetting.upsert({
        where: { key: SETUP_ADMIN_KEY },
        create: { key: SETUP_ADMIN_KEY, value, updatedAt: input.at },
        update: { value, updatedAt: input.at },
      })

      return { invitationId: invitation.id, userId: user.id }
    })
  }
}
