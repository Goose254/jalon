// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { ChangeOrigin, UserRef } from '@/types/issues/issues.types'

/** Commentaire d'un ticket */
export type Comment = {
  id: string
  author: UserRef | null
  /** Présente pour un commentaire écrit par une règle d'automatisation, sans auteur */
  origin?: ChangeOrigin
  body: Document
  createdAt: string
  /** Date de la dernière modification ; nulle si le commentaire n'a jamais changé */
  editedAt: string | null
  /** Vrai quand les invités du ticket lisent ce commentaire */
  guestVisible: boolean
  /** Vrai pour le commentaire d'un invité, même quand son compte a été supprimé */
  byGuest: boolean
}

/** Réponse à une modification : `guestVisibilityReset` dit que les invités ne lisent plus le commentaire */
export type EditedComment = Comment & { guestVisibilityReset: boolean }

/** Page de commentaires */
export type CommentPage = {
  comments: Comment[]
  nextCursor: string | null
}

/** Pièce jointe d'un ticket */
export type Attachment = {
  id: string
  fileName: string
  contentType: string
  size: number
  sha256: string
  uploader: UserRef | null
  createdAt: string
}

/** Types de lien stockés */
export type LinkType = 'blocks' | 'relates' | 'duplicates' | 'clones'

/** Sens d'un lien vu depuis le ticket affiché */
export type LinkRelation =
  'blocks' | 'blocked_by' | 'relates' | 'duplicates' | 'duplicated_by' | 'clones' | 'cloned_by'

/** Ticket à l'autre bout d'un lien ; rien d'autre qu'un indicateur quand il n'est pas lisible */
export type LinkedIssue =
  | {
      visible: true
      key: string
      title: string
      projectId: string
      number: number
      status: { id: string; name: string; category: IssueStatusCategory }
    }
  | { visible: false }

/** Lien entre deux tickets */
export type IssueLink = {
  id: string
  type: LinkType
  relation: LinkRelation
  issue: LinkedIssue
  createdAt: string
}

/** Corps de création d'un lien */
export type CreateLinkInput = {
  type: LinkType
  targetKey: string
}

/** Envoi d'un fichier en cours */
export type UploadProgress = {
  loaded: number
  total: number
}
