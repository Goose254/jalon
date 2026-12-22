// -- Imports bibliothèques --
import type { NotificationPreferenceKind } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '@/types/issues/issues.types'

/** Ce qui a déclenché une notification */
export type NotificationKind =
  'assigned' | 'mentioned' | 'comment' | 'status_changed' | 'automation'

/** Ce qui a causé une notification quand ce n'est pas une personne */
export type NotificationSource =
  | {
      /** Demande de fusion GitLab qui a déplacé un ticket vers un statut */
      system: 'gitlab'
      /** Nom du statut atteint */
      toStatus: string
      mergeRequest: { iid: number; title: string; repository: string }
    }
  | {
      /** Règle d'automatisation du projet qui assigne ou prévient */
      system: 'automation'
      rule: { id: string; name: string }
    }
  | {
      /** Récurrence du projet qui a créé le ticket assigné */
      system: 'recurrence'
      recurrence: { id: string; name: string }
    }

/** Notification de la personne connectée, avec le ticket dont elle parle */
export type AppNotification = {
  id: string
  kind: NotificationKind
  issue: {
    key: string
    title: string
    projectId: string
    number: number
  }
  /** Auteur de l'événement ; nul quand son compte n'existe plus */
  actor: UserRef | null
  /** Présente pour un changement fait par GitLab, une règle d'automatisation ou une récurrence */
  source?: NotificationSource
  createdAt: string
  read: boolean
}

/** Page de notifications, la plus récente d'abord */
export type NotificationPage = {
  notifications: AppNotification[]
  nextCursor: string | null
}

/** Réglage d'un événement : dans l'application et par courriel */
export type ChannelPreference = {
  /** Détermine si l'événement notifie dans l'application */
  inApp: boolean
  /** Détermine si l'événement notifie par courriel */
  email: boolean
}

/** Préférences de notification du compte : un réglage par événement, et le résumé quotidien */
export type NotificationPreferences = {
  /** Réglage de chaque événement */
  kinds: Record<NotificationPreferenceKind, ChannelPreference>
  /** Détermine si les courriels sont groupés dans un résumé quotidien */
  digest: boolean
}

/** Changement partiel : un canal d'un événement, ou le résumé */
export type NotificationPreferencesChange = {
  /** Événements dont un canal change */
  kinds?: Partial<Record<NotificationPreferenceKind, Partial<ChannelPreference>>>
  /** Nouvel état du résumé quotidien */
  digest?: boolean
}
