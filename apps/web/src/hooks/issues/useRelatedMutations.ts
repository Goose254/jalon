// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import type { EditCommentVariables, RelatedMutations } from '@/hooks/issues/types'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import {
  addComment,
  addLink,
  deleteAttachment,
  deleteComment,
  deleteLink,
  editComment,
} from '@/services/issues/related.service'
import type { Comment, CreateLinkInput, IssueLink } from '@/types/issues/related.types'

/**
 * Commentaires, liens et pièces jointes d'un ticket : aucune mise à jour optimiste, le cache du ticket
 * (compteurs, historique et sous-ressources) est invalidé quand le serveur a répondu.
 */
export const useRelatedMutations = (projectId: string, number: number): RelatedMutations => {
  const client: QueryClient = useQueryClient()
  const settle = (): Promise<void> =>
    client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) })

  return {
    addComment: useMutation<Comment, Error, Document>({
      mutationFn: (body: Document): Promise<Comment> => addComment(projectId, number, body),
      onSettled: settle,
    }),
    editComment: useMutation<Comment, Error, EditCommentVariables>({
      mutationFn: ({ commentId, body }: EditCommentVariables): Promise<Comment> =>
        editComment(projectId, number, commentId, body),
      onSettled: settle,
    }),
    removeComment: useMutation<void, Error, string>({
      mutationFn: (commentId: string): Promise<void> => deleteComment(projectId, number, commentId),
      onSettled: settle,
    }),
    addLink: useMutation<IssueLink, Error, CreateLinkInput>({
      mutationFn: (input: CreateLinkInput): Promise<IssueLink> => addLink(projectId, number, input),
      onSettled: settle,
    }),
    removeLink: useMutation<void, Error, string>({
      mutationFn: (linkId: string): Promise<void> => deleteLink(projectId, number, linkId),
      onSettled: settle,
    }),
    removeAttachment: useMutation<void, Error, string>({
      mutationFn: (attachmentId: string): Promise<void> =>
        deleteAttachment(projectId, number, attachmentId),
      onSettled: settle,
    }),
  }
}
