// -- Imports bibliothèques --
import type { GuestAdminView, GuestInviteInput, GuestScopeRefInput } from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'

const BASE: string = '/admin/guests'

export const fetchGuestAdmin = (): Promise<GuestAdminView> => apiClient.get<GuestAdminView>(BASE)

export const setInstanceGuests = (enabled: boolean): Promise<GuestAdminView> =>
  apiClient.put<GuestAdminView>(`${BASE}/settings`, { enabled })

/** Invite un invité (nom, adresse) et le rattache aux projets et espaces choisis. */
export const inviteGuestAccount = (input: GuestInviteInput): Promise<GuestAdminView> =>
  apiClient.post<GuestAdminView>(BASE, input)

export const attachGuestScope = (
  guestId: string,
  scope: GuestScopeRefInput,
): Promise<GuestAdminView> =>
  apiClient.post<GuestAdminView>(`${BASE}/${encodeURIComponent(guestId)}/scopes`, scope)

export const detachGuestScope = (
  guestId: string,
  scope: GuestScopeRefInput,
): Promise<GuestAdminView> =>
  apiClient.delete<GuestAdminView>(
    `${BASE}/${encodeURIComponent(guestId)}/scopes/${scope.kind}/${encodeURIComponent(scope.id)}`,
  )

export const deactivateGuest = (guestId: string): Promise<GuestAdminView> =>
  apiClient.post<GuestAdminView>(`${BASE}/${encodeURIComponent(guestId)}/deactivate`)

export const activateGuest = (guestId: string): Promise<GuestAdminView> =>
  apiClient.post<GuestAdminView>(`${BASE}/${encodeURIComponent(guestId)}/activate`)

export const deleteGuest = async (guestId: string): Promise<void> => {
  await apiClient.delete<void>(`${BASE}/${encodeURIComponent(guestId)}`)
}
