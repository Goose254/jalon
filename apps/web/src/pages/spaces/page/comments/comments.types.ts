// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'

// -- Imports internes --
import type { PageCommentMutations } from '@/hooks/spaces/usePageMutations'
import type { PageAccess, PageSectionProps } from '@/pages/spaces/page/page.types'
import type { PageComment } from '@/types/spaces/spaces.types'

/** Propriétés de la section des commentaires */
export type CommentsSectionProps = PageSectionProps

/** Propriétés d'un commentaire */
export type CommentItemProps = {
  comment: PageComment
  pageId: string
  access: PageAccess
  people: readonly { id: string; displayName: string }[]
  mutations: PageCommentMutations
  onFailure: (error: Error | null) => void
}

/** Propriétés du champ de commentaire avec ses boutons */
export type CommentEditorProps = {
  initial: Document | null
  people: readonly { id: string; displayName: string }[]
  label: string
  submitLabel: string
  pending: boolean
  error: Error | null
  autoFocus?: boolean
  onSubmit: (document: Document) => void
  onCancel?: () => void
}
