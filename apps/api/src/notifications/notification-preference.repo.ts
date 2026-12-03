// -- Imports bibliothèques --
import type { ChannelPreference, NotificationPreferenceKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Réglages modifiés par les personnes : une ligne par événement, et l'indicateur du résumé quotidien. */
@Injectable()
export class NotificationPreferenceRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Réglages modifiés de ces comptes pour un événement ; un compte absent garde l'origine. */
  async overrides(
    userIds: readonly string[],
    kind: NotificationPreferenceKind,
  ): Promise<Map<string, ChannelPreference>> {
    const rows = await this.prisma.notificationPreference.findMany({
      where: { userId: { in: [...userIds] }, kind },
      select: { userId: true, inApp: true, email: true },
    })

    return new Map(rows.map((row) => [row.userId, { inApp: row.inApp, email: row.email }]))
  }

  /** Parmi ces comptes, ceux qui reçoivent un résumé quotidien au lieu des courriels immédiats. */
  async digestUsers(userIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...userIds] }, digestEnabled: true },
      select: { id: true },
    })

    return new Set(rows.map((row) => row.id))
  }

  /** Tous les réglages modifiés d'un compte, par événement. */
  async overridesOf(userId: string): Promise<{ kind: string; inApp: boolean; email: boolean }[]> {
    return this.prisma.notificationPreference.findMany({
      where: { userId },
      select: { kind: true, inApp: true, email: true },
    })
  }

  async digestOf(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { digestEnabled: true },
    })

    return user.digestEnabled
  }

  /** Enregistre les réglages complets des événements donnés, et le résumé quand il est fourni. */
  async save(
    userId: string,
    kinds: readonly { kind: NotificationPreferenceKind; inApp: boolean; email: boolean }[],
    digest: boolean | undefined,
  ): Promise<void> {
    await this.prisma.$transaction([
      ...kinds.map(({ kind, inApp, email }) =>
        this.prisma.notificationPreference.upsert({
          where: { userId_kind: { userId, kind } },
          create: { userId, kind, inApp, email },
          update: { inApp, email },
        }),
      ),
      ...(digest === undefined
        ? []
        : [this.prisma.user.update({ where: { id: userId }, data: { digestEnabled: digest } })]),
      // Sans résumé, ce qui attendait d'y figurer ne partira jamais : on le retire plutôt que de le garder.
      ...(digest === false
        ? [
            this.prisma.notification.updateMany({
              where: { recipientId: userId, digestPending: true },
              data: { digestPending: false },
            }),
            this.prisma.pageNotification.updateMany({
              where: { recipientId: userId, digestPending: true },
              data: { digestPending: false },
            }),
          ]
        : []),
    ])
  }
}
