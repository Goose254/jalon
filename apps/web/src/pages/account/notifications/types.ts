// -- Imports bibliothèques --
import type { NotificationPreferenceKind } from '@jalon/shared'

// -- Imports internes --
import type { ChannelPreference } from '@/types/notifications/notifications.types'

/** Propriétés de la ligne d'un événement */
export type NotificationKindRowProps = {
  /** Événement réglé */
  kind: NotificationPreferenceKind
  /** Détermine si l'événement notifie dans l'application */
  inApp: boolean
  /** Détermine si l'événement notifie par courriel */
  email: boolean
  /** Appelé avec le canal qui change */
  onChange: (change: Partial<ChannelPreference>) => void
}
