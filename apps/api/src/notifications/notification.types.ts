/** Ce qui a déclenché une notification. */
export const NOTIFICATION_KINDS = ['assigned', 'mentioned', 'comment', 'status_changed'] as const

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

/** Les notifications d'un événement : une par destinataire, déjà débarrassées de l'auteur et de qui ne lit pas le projet. */
export type NotificationPlan = { recipients: { userId: string; kind: NotificationKind }[] }

export const EMPTY_PLAN: NotificationPlan = { recipients: [] }

/** Une notification telle que les routes la servent. */
export type NotificationView = {
  id: string
  kind: NotificationKind
  issue: { key: string; title: string; projectId: string; number: number }
  actor: { id: string; displayName: string } | null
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
