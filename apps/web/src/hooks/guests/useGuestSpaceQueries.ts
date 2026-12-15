// -- Imports bibliothèques --
import type {
  GuestCommentView,
  GuestItemView,
  GuestMeView,
  GuestPageView,
  GuestPreferencesInput,
  GuestTicketView,
} from '@jalon/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { GUEST_KEYS } from '@/services/guests/guestKeys'
import {
  fetchGuestComments,
  fetchGuestItems,
  fetchGuestMe,
  fetchGuestPage,
  fetchGuestTicket,
  postGuestComment,
  updateGuestMe,
} from '@/services/guests/guestSpace.service'

/** Le compte invité connecté ; un refus n'est pas retenté, le garde décide aussitôt. */
export const useGuestMe = (): UseQueryResult<GuestMeView, Error> =>
  useQuery<GuestMeView, Error>({ queryKey: GUEST_KEYS.me, queryFn: fetchGuestMe, retry: false })

export const useGuestItems = (): UseQueryResult<GuestItemView[], Error> =>
  useQuery<GuestItemView[], Error>({ queryKey: GUEST_KEYS.items, queryFn: fetchGuestItems })

/** Un élément retiré répond 404 : rien à retenter. */
export const useGuestTicket = (shareId: string): UseQueryResult<GuestTicketView, Error> =>
  useQuery<GuestTicketView, Error>({
    queryKey: GUEST_KEYS.ticket(shareId),
    queryFn: (): Promise<GuestTicketView> => fetchGuestTicket(shareId),
    retry: false,
  })

export const useGuestComments = (shareId: string): UseQueryResult<GuestCommentView[], Error> =>
  useQuery<GuestCommentView[], Error>({
    queryKey: GUEST_KEYS.comments(shareId),
    queryFn: (): Promise<GuestCommentView[]> => fetchGuestComments(shareId),
    retry: false,
  })

export const useGuestPage = (shareId: string): UseQueryResult<GuestPageView, Error> =>
  useQuery<GuestPageView, Error>({
    queryKey: GUEST_KEYS.page(shareId),
    queryFn: (): Promise<GuestPageView> => fetchGuestPage(shareId),
    retry: false,
  })

export const useGuestComment = (
  shareId: string,
): UseMutationResult<GuestCommentView, Error, string> => {
  const queryClient = useQueryClient()

  return useMutation<GuestCommentView, Error, string>({
    mutationFn: (text: string): Promise<GuestCommentView> => postGuestComment(shareId, text),
    onSettled: (): Promise<void> =>
      queryClient.invalidateQueries({ queryKey: GUEST_KEYS.comments(shareId) }),
  })
}

export const useGuestPreferences = (): UseMutationResult<
  GuestMeView,
  Error,
  GuestPreferencesInput
> => {
  const queryClient = useQueryClient()

  return useMutation<GuestMeView, Error, GuestPreferencesInput>({
    mutationFn: updateGuestMe,
    onSuccess: (me: GuestMeView): void => {
      queryClient.setQueryData(GUEST_KEYS.me, me)
    },
  })
}
