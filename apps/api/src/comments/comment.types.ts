// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { UserRef } from '../issues/issue.types.js'

/** Un commentaire tel que les routes le servent ; `editedAt` reste nul tant qu'il n'a pas été modifié. */
export type CommentView = {
  id: string
  author: UserRef | null
  body: Document
  createdAt: Date
  editedAt: Date | null
}

/** Ce que la décision d'un droit lit d'un commentaire. */
export type CommentRecord = { id: string; authorId: string | null; body: Document }
