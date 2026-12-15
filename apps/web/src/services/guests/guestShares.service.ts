// -- Imports bibliothèques --
import type { GuestScopeView, GuestShareInput, GuestSharesSummary } from '@jalon/shared'

// -- Imports internes --
import { parseComment } from '@/schemas/issues/related.schemas'
import { apiClient } from '@/services/api/client'
import type { GuestScopeRef } from '@/types/guests/guest.types'
import type { Comment } from '@/types/issues/related.types'

const issueSharesPath = (projectId: string, number: number): string =>
  `/projects/${encodeURIComponent(projectId)}/issues/${number}/guest-shares`

const pageSharesPath = (pageId: string): string =>
  `/pages/${encodeURIComponent(pageId)}/guest-shares`

const scopePath = (scope: GuestScopeRef): string =>
  scope.kind === 'project'
    ? `/projects/${encodeURIComponent(scope.id)}/guests`
    : `/spaces/${encodeURIComponent(scope.id)}/guests`

export const fetchIssueGuestShares = (
  projectId: string,
  number: number,
): Promise<GuestSharesSummary> =>
  apiClient.get<GuestSharesSummary>(issueSharesPath(projectId, number))

export const shareIssueWithGuest = (
  projectId: string,
  number: number,
  input: GuestShareInput,
): Promise<GuestSharesSummary> =>
  apiClient.post<GuestSharesSummary>(issueSharesPath(projectId, number), input)

export const revokeIssueGuestShare = (
  projectId: string,
  number: number,
  shareId: string,
): Promise<GuestSharesSummary> =>
  apiClient.delete<GuestSharesSummary>(
    `${issueSharesPath(projectId, number)}/${encodeURIComponent(shareId)}`,
  )

export const fetchPageGuestShares = (pageId: string): Promise<GuestSharesSummary> =>
  apiClient.get<GuestSharesSummary>(pageSharesPath(pageId))

export const sharePageWithGuest = (
  pageId: string,
  input: GuestShareInput,
): Promise<GuestSharesSummary> => apiClient.post<GuestSharesSummary>(pageSharesPath(pageId), input)

export const revokePageGuestShare = (
  pageId: string,
  shareId: string,
): Promise<GuestSharesSummary> =>
  apiClient.delete<GuestSharesSummary>(`${pageSharesPath(pageId)}/${encodeURIComponent(shareId)}`)

export const fetchGuestScope = (scope: GuestScopeRef): Promise<GuestScopeView> =>
  apiClient.get<GuestScopeView>(scopePath(scope))

export const setGuestScopeSwitch = (
  scope: GuestScopeRef,
  enabled: boolean,
): Promise<GuestScopeView> =>
  apiClient.put<GuestScopeView>(`${scopePath(scope)}/settings`, { enabled })

/** Rend un commentaire d'un membre visible ou non des invités du ticket. */
export const setCommentGuestVisible = async (
  projectId: string,
  number: number,
  commentId: string,
  visible: boolean,
): Promise<Comment> =>
  parseComment(
    await apiClient.patch<unknown>(
      `/projects/${encodeURIComponent(projectId)}/issues/${number}/comments/${encodeURIComponent(commentId)}/guest-visibility`,
      { visible },
    ),
  )
