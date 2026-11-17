// -- Imports internes --
import type { UserRef } from '@/types/issues/issues.types'

/** Ce qui a déclenché une notification */
export type NotificationKind = 'assigned' | 'mentioned' | 'comment' | 'status_changed'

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
  createdAt: string
  read: boolean
}

/** Page de notifications, la plus récente d'abord */
export type NotificationPage = {
  notifications: AppNotification[]
  nextCursor: string | null
}

/** Courriels de notification du compte */
export type NotificationPreferences = {
  emailOnAssignment: boolean
  emailOnMention: boolean
}
