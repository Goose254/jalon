// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { UserRef } from '../issues/issue.types.js'

/** Un commentaire de page tel que les routes le servent ; `editedAt` reste nul tant qu'il n'a pas été modifié. */
export type PageCommentView = {
  id: string
  author: UserRef | null
  body: Document
  createdAt: Date
  editedAt: Date | null
  resolved: boolean
  resolvedAt: Date | null
  resolvedBy: UserRef | null
}

/** Ce que la décision d'un droit lit d'un commentaire. */
export type PageCommentRecord = {
  id: string
  authorId: string | null
  body: Document
  resolvedAt: Date | null
}

export type PageCommentPage = { comments: PageCommentView[]; nextCursor: string | null }
