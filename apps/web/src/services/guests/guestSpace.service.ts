// -- Imports bibliothèques --
import type {
  GuestCommentView,
  GuestItemView,
  GuestMeView,
  GuestPageView,
  GuestPreferencesInput,
  GuestTicketView,
} from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'

/*
 * Les seules routes que l'espace invité appelle : celles de `/api/guest` et, pour son compte, la sécurité et les
 * sessions. Un 401 n'est jamais redirigé ici : le garde de l'espace invité décide.
 */

const OWN_401 = { redirectOnAuthError: false } as const

export const fetchGuestMe = (): Promise<GuestMeView> =>
  apiClient.get<GuestMeView>('/guest/me', OWN_401)

export const updateGuestMe = (change: GuestPreferencesInput): Promise<GuestMeView> =>
  apiClient.patch<GuestMeView>('/guest/me', change)

export const fetchGuestItems = async (): Promise<GuestItemView[]> =>
  (await apiClient.get<{ items: GuestItemView[] }>('/guest/items')).items

export const fetchGuestTicket = (shareId: string): Promise<GuestTicketView> =>
  apiClient.get<GuestTicketView>(`/guest/tickets/${encodeURIComponent(shareId)}`)

export const fetchGuestComments = async (shareId: string): Promise<GuestCommentView[]> =>
  (
    await apiClient.get<{ comments: GuestCommentView[] }>(
      `/guest/tickets/${encodeURIComponent(shareId)}/comments`,
    )
  ).comments

export const postGuestComment = (shareId: string, text: string): Promise<GuestCommentView> =>
  apiClient.post<GuestCommentView>(`/guest/tickets/${encodeURIComponent(shareId)}/comments`, {
    text,
  })

export const fetchGuestPage = (shareId: string): Promise<GuestPageView> =>
  apiClient.get<GuestPageView>(`/guest/pages/${encodeURIComponent(shareId)}`)

/** Adresse d'une image d'une page partagée : la route de l'invité, jamais celle des membres. */
export const guestPageImageUrl = (shareId: string, attachmentId: string): string =>
  `/api/guest/pages/${encodeURIComponent(shareId)}/files/${encodeURIComponent(attachmentId)}`
