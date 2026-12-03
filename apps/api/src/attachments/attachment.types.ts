// -- Imports internes --
import type { UserRefRow } from '../identity/user-ref.js'
import type { UserRef } from '../issues/issue.types.js'

/** Nombre maximal de pièces jointes d'un ticket. */
export const ATTACHMENTS_MAX = 50

/** Une pièce jointe telle que les routes la servent. */
export type AttachmentView = {
  id: string
  fileName: string
  /** Type reconnu d'après le contenu. */
  contentType: string
  size: number
  sha256: string
  uploader: UserRef | null
  createdAt: Date
}

/** Une pièce jointe telle que la base la rend, avec ce qu'il faut pour la servir ou la supprimer. */
export type AttachmentRecord = Omit<AttachmentView, 'uploader'> & {
  uploader: UserRefRow | null
  storageKey: string
  uploaderId: string | null
}

export type NewAttachment = {
  fileName: string
  contentType: string
  size: number
  sha256: string
  storageKey: string
}
