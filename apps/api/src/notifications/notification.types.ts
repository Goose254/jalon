// -- Imports bibliothèques --
import type { ChannelPreference, NotificationPreferenceKind } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'

/** Ce qui a déclenché une notification. */
export const NOTIFICATION_KINDS = [
  'assigned',
  'mentioned',
  'comment',
  'status_changed',
  'automation',
] as const

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

/**
 * Ce qui a causé une notification quand ce n'est pas une personne : la demande de fusion GitLab qui a déplacé un
 * ticket vers `toStatus` (titre et dépôt, sans adresse), la règle d'automatisation qui signale le ticket, ou la
 * récurrence qui l'a créé.
 */
export type NotificationSource =
  | {
      system: 'gitlab'
      toStatus: string
      mergeRequest: { iid: number; title: string; repository: string }
    }
  | { system: 'automation'; rule: { id: string; name: string } }
  | { system: 'recurrence'; recurrence: { id: string; name: string } }

/** Quand un courriel part : tout de suite, dans le résumé quotidien, ou pas du tout. */
export type EmailDelivery = 'now' | 'digest' | 'none'

/** Ce qu'une personne reçoit d'un événement, après ses préférences. */
export type Delivery = { inApp: boolean; email: EmailDelivery }

/**
 * Les notifications d'un événement : une par destinataire, déjà débarrassées de l'auteur, de qui ne lit pas le
 * projet et de qui ne veut rien en recevoir. `source` dit ce qui a causé l'événement quand ce n'est pas une personne.
 */
export type NotificationPlan = {
  recipients: ({ userId: string; kind: NotificationKind } & Delivery)[]
  source?: NotificationSource
}

export const EMPTY_PLAN: NotificationPlan = { recipients: [] }

/** Une notification telle que les routes la servent. */
export type NotificationView = {
  id: string
  kind: NotificationKind
  issue: { key: string; title: string; projectId: string; number: number }
  actor: UserRef | null
  /** Présente pour un changement de statut automatique, une règle ou une récurrence ; absente des notifications d'une personne. */
  source?: NotificationSource
  createdAt: Date
  read: boolean
}

export type NotificationPage = { notifications: NotificationView[]; nextCursor: string | null }

/** Réglages d'une personne : dans l'application et par courriel pour chaque événement, et le résumé quotidien. */
export type NotificationPreferences = {
  kinds: Record<NotificationPreferenceKind, ChannelPreference>
  digest: boolean
}

/** Le ticket dont parle un événement, pour le courriel. */
export type NotifiedIssue = {
  id: string
  key: string
  title: string
  projectId: string
  number: number
}
