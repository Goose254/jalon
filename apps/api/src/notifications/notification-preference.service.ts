// -- Imports bibliothèques --
import { DEFAULT_NOTIFICATION_PREFERENCES, NOTIFICATION_PREFERENCE_KINDS } from '@jalon/shared'
import type { ChannelPreference, NotificationPreferenceKind } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { NotificationPreferenceRepo } from './notification-preference.repo.js'
import type { PreferencesBody } from './notification.schemas.js'
import type { Delivery, NotificationPreferences } from './notification.types.js'

const isKind = (value: string): value is NotificationPreferenceKind =>
  (NOTIFICATION_PREFERENCE_KINDS as readonly string[]).includes(value)

/**
 * Le seul endroit où les préférences de notification sont lues : le plan d'un événement, l'envoi des courriels et la
 * page du compte passent par lui. Une préférence ne fait que retirer : qui peut recevoir un événement est décidé avant,
 * par la lecture du projet ou de la page.
 */
@Injectable()
export class NotificationPreferenceService {
  constructor(private readonly repo: NotificationPreferenceRepo) {}

  /** Ce que chaque compte reçoit d'un événement : les réglages d'origine, ceux de la personne, puis son résumé. */
  async deliveries(
    userIds: readonly string[],
    kind: NotificationPreferenceKind,
  ): Promise<Map<string, Delivery>> {
    const [overrides, digest] = await Promise.all([
      this.repo.overrides(userIds, kind),
      this.repo.digestUsers(userIds),
    ])

    return new Map(
      userIds.map((userId): [string, Delivery] => {
        const channels = overrides.get(userId) ?? DEFAULT_NOTIFICATION_PREFERENCES[kind]

        return [
          userId,
          {
            inApp: channels.inApp,
            email: !channels.email ? 'none' : digest.has(userId) ? 'digest' : 'now',
          },
        ]
      }),
    )
  }

  async view(userId: string): Promise<NotificationPreferences> {
    const [rows, digest] = await Promise.all([
      this.repo.overridesOf(userId),
      this.repo.digestOf(userId),
    ])
    const kinds = { ...DEFAULT_NOTIFICATION_PREFERENCES }
    for (const row of rows) {
      if (isKind(row.kind)) {
        kinds[row.kind] = { inApp: row.inApp, email: row.email }
      }
    }

    return { kinds, digest }
  }

  /** Applique un changement partiel : un événement garde le canal que le corps ne nomme pas. */
  async update(userId: string, change: PreferencesBody): Promise<NotificationPreferences> {
    const current = await this.view(userId)
    const merged: { kind: NotificationPreferenceKind; inApp: boolean; email: boolean }[] = []
    for (const kind of NOTIFICATION_PREFERENCE_KINDS) {
      const partial: Partial<ChannelPreference> | undefined = change.kinds?.[kind]
      if (partial !== undefined) {
        merged.push({ kind, ...current.kinds[kind], ...partial })
      }
    }
    await this.repo.save(userId, merged, change.digest)

    return this.view(userId)
  }
}
