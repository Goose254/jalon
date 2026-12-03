// -- Imports internes --
import type { Delivery } from './notification.types.js'
import type { UserRef } from '../identity/user-ref.js'

/** Une mention dans un commentaire de page, telle que les routes la servent. */
export type PageNotificationView = {
  id: string
  kind: 'mentioned'
  page: { id: string; title: string; spaceId: string; spaceKey: string }
  actor: UserRef | null
  createdAt: Date
  read: boolean
}

export type PageNotificationPage = {
  notifications: PageNotificationView[]
  nextCursor: string | null
  /** Mentions de page non lues, toutes pages de résultats confondues. */
  unreadCount: number
}

/** La page dont parle une mention, pour le courriel. */
export type NotifiedPage = { id: string; title: string; spaceKey: string }

/** Une personne mentionnée dans un commentaire de page, avec ce qu'elle veut en recevoir. */
export type PageRecipient = { userId: string } & Delivery
