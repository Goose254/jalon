// -- Imports bibliothèques --
import type { GuestShareInput, GuestSharesSummary } from '@jalon/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient, UseMutationResult, UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { CommentVisibilityVariables, GuestShareMutations } from '@/hooks/guests/types'
import { GUEST_KEYS } from '@/services/guests/guestKeys'
import {
  fetchIssueGuestShares,
  fetchPageGuestShares,
  revokeIssueGuestShare,
  revokePageGuestShare,
  setCommentGuestVisible,
  shareIssueWithGuest,
  sharePageWithGuest,
} from '@/services/guests/guestShares.service'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import type { GuestShareTarget } from '@/types/guests/guest.types'
import type { Comment } from '@/types/issues/related.types'

const keyOf = (target: GuestShareTarget): readonly unknown[] =>
  target.kind === 'ticket'
    ? GUEST_KEYS.issueShares(target.projectId, target.number)
    : GUEST_KEYS.pageShares(target.pageId)

/**
 * Partages d'un élément vus par un membre : le nombre de partages vivants pour toute personne qui le lit, la liste et
 * les invités possibles pour qui les gère. Un refus ou une panne ne montre rien : le bandeau ne fait que renseigner.
 */
export const useGuestShares = (
  target: GuestShareTarget,
): UseQueryResult<GuestSharesSummary, Error> =>
  useQuery<GuestSharesSummary, Error>({
    queryKey: keyOf(target),
    queryFn: (): Promise<GuestSharesSummary> =>
      target.kind === 'ticket'
        ? fetchIssueGuestShares(target.projectId, target.number)
        : fetchPageGuestShares(target.pageId),
    retry: false,
  })

/** Partager et retirer : la réponse est le nouvel état des partages de l'élément. */
export const useGuestShareMutations = (target: GuestShareTarget): GuestShareMutations => {
  const client: QueryClient = useQueryClient()
  const store = (summary: GuestSharesSummary): void => {
    client.setQueryData(keyOf(target), summary)
  }

  return {
    share: useMutation<GuestSharesSummary, Error, GuestShareInput>({
      mutationFn: (input: GuestShareInput): Promise<GuestSharesSummary> =>
        target.kind === 'ticket'
          ? shareIssueWithGuest(target.projectId, target.number, input)
          : sharePageWithGuest(target.pageId, input),
      onSuccess: store,
    }),
    revoke: useMutation<GuestSharesSummary, Error, string>({
      mutationFn: (shareId: string): Promise<GuestSharesSummary> =>
        target.kind === 'ticket'
          ? revokeIssueGuestShare(target.projectId, target.number, shareId)
          : revokePageGuestShare(target.pageId, shareId),
      onSuccess: store,
    }),
  }
}

/** Rend un commentaire visible ou non des invités ; les commentaires du ticket sont relus ensuite. */
export const useCommentGuestVisibility = (
  projectId: string,
  number: number,
): UseMutationResult<Comment, Error, CommentVisibilityVariables> => {
  const client: QueryClient = useQueryClient()

  return useMutation<Comment, Error, CommentVisibilityVariables>({
    mutationFn: ({ commentId, visible }: CommentVisibilityVariables): Promise<Comment> =>
      setCommentGuestVisible(projectId, number, commentId, visible),
    onSettled: (): Promise<void> =>
      client.invalidateQueries({ queryKey: ISSUE_KEYS.comments(projectId, number) }),
  })
}
