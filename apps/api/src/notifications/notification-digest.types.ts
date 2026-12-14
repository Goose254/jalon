// -- Imports internes --
import type { NotificationKind } from './notification.types.js'

/** Personne qui reçoit un résumé, avec son affichage des dates et sa langue. */
export type DigestPerson = {
  id: string
  email: string
  timeZone: string | null
  dateFormat: string | null
  language: string
}

/** Un événement en attente d'un résumé : un ticket ou une page. */
export type DigestRow =
  | {
      source: 'issue'
      id: string
      kind: NotificationKind
      createdAt: Date
      actorName: string | null
      projectId: string
      issueKey: string
      number: number
      title: string
    }
  | {
      source: 'page'
      id: string
      kind: 'page_mentioned'
      createdAt: Date
      actorName: string | null
      pageId: string
      spaceKey: string
      title: string
    }
