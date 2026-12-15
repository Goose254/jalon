// -- Imports bibliothèques --
import type { GuestAdminView, GuestInviteInput } from '@jalon/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient, UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { GuestAdminMutations, GuestScopeChange } from '@/hooks/guests/types'
import {
  activateGuest,
  attachGuestScope,
  deactivateGuest,
  deleteGuest,
  detachGuestScope,
  fetchGuestAdmin,
  inviteGuestAccount,
  setInstanceGuests,
} from '@/services/guests/guestAdmin.service'
import { GUEST_KEYS } from '@/services/guests/guestKeys'

/** Les comptes invités de l'instance et l'interrupteur général. */
export const useGuestAdmin = (): UseQueryResult<GuestAdminView, Error> =>
  useQuery<GuestAdminView, Error>({ queryKey: GUEST_KEYS.admin, queryFn: fetchGuestAdmin })

export const useGuestAdminMutations = (): GuestAdminMutations => {
  const client: QueryClient = useQueryClient()
  const store = (view: GuestAdminView): void => {
    client.setQueryData(GUEST_KEYS.admin, view)
  }

  return {
    setSwitch: useMutation<GuestAdminView, Error, boolean>({
      mutationFn: setInstanceGuests,
      onSuccess: store,
    }),
    deactivate: useMutation<GuestAdminView, Error, string>({
      mutationFn: deactivateGuest,
      onSuccess: store,
    }),
    activate: useMutation<GuestAdminView, Error, string>({
      mutationFn: activateGuest,
      onSuccess: store,
    }),
    remove: useMutation<void, Error, string>({
      mutationFn: deleteGuest,
      onSettled: (): Promise<void> => client.invalidateQueries({ queryKey: GUEST_KEYS.admin }),
    }),
    invite: useMutation<GuestAdminView, Error, GuestInviteInput>({
      mutationFn: inviteGuestAccount,
      onSuccess: store,
    }),
    attach: useMutation<GuestAdminView, Error, GuestScopeChange>({
      mutationFn: ({ guestId, scope }: GuestScopeChange): Promise<GuestAdminView> =>
        attachGuestScope(guestId, scope),
      onSuccess: store,
    }),
    detach: useMutation<GuestAdminView, Error, GuestScopeChange>({
      mutationFn: ({ guestId, scope }: GuestScopeChange): Promise<GuestAdminView> =>
        detachGuestScope(guestId, scope),
      onSuccess: store,
    }),
  }
}
