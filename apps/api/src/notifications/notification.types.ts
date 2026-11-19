// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'

/** Ce qui a déclenché une notification. */
export const NOTIFICATION_KINDS = ['assigned', 'mentioned', 'comment', 'status_changed'] as const

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

/** La demande de fusion GitLab qui a déplacé un ticket vers `toStatus` : titre et dépôt, sans adresse. */
export type NotificationSource = {
  system: 'gitlab'
  toStatus: string
  mergeRequest: { iid: number; title: string; repository: string }
}

/**
 * Les notifications d'un événement : une par destinataire, déjà débarrassées de l'auteur et de qui ne lit pas le
 * projet. `source` dit ce qui a causé l'événement quand ce n'est pas une personne.
 */
export type NotificationPlan = {
  recipients: { userId: string; kind: NotificationKind }[]
  source?: NotificationSource
}

export const EMPTY_PLAN: NotificationPlan = { recipients: [] }

/** Une notification telle que les routes la servent. */
export type NotificationView = {
  id: string
  kind: NotificationKind
  issue: { key: string; title: string; projectId: string; number: number }
  actor: UserRef | null
  /** Présente pour un changement de statut automatique ; absente des notifications d'une personne. */
  source?: NotificationSource
  createdAt: Date
  read: boolean
}

export type NotificationPage = { notifications: NotificationView[]; nextCursor: string | null }

export type NotificationPreferences = { emailOnAssignment: boolean; emailOnMention: boolean }

/** Le ticket dont parle un événement, pour le courriel. */
export type NotifiedIssue = {
  id: string
  key: string
  title: string
  projectId: string
  number: number
}
