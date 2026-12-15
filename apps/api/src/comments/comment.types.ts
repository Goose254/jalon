// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { RecordedOrigin, UserRef } from '../issues/issue.types.js'

/**
 * Un commentaire tel que les routes le servent ; `editedAt` reste nul tant qu'il n'a pas été modifié. Un commentaire
 * écrit par une règle d'automatisation n'a pas d'auteur et porte `origin` ; celui d'une réponse par courriel a son
 * auteur et porte aussi `origin`. `byGuest` marque le commentaire d'un invité
 * (même quand son compte a été supprimé et que `author` est nul) ; `guestVisible`, un commentaire que les invités du
 * ticket lisent.
 */
export type CommentView = {
  id: string
  author: UserRef | null
  origin?: RecordedOrigin
  body: Document
  createdAt: Date
  editedAt: Date | null
  guestVisible: boolean
  byGuest: boolean
}

/** Réponse à une modification : `guestVisibilityReset` dit que le commentaire n'est plus visible des invités. */
export type CommentEditView = CommentView & { guestVisibilityReset: boolean }

/** Ce que la décision d'un droit lit d'un commentaire. */
export type CommentRecord = {
  id: string
  authorId: string | null
  body: Document
  guestVisible: boolean
  byGuest: boolean
}
