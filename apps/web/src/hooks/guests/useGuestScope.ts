// -- Imports bibliothèques --
import type { GuestScopeShareView, GuestScopeView } from '@jalon/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient, UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { GuestScopeMutations } from '@/hooks/guests/types'
import { GUEST_KEYS } from '@/services/guests/guestKeys'
import {
  fetchGuestScope,
  revokeIssueGuestShare,
  revokePageGuestShare,
  setGuestScopeSwitch,
} from '@/services/guests/guestShares.service'
import type { GuestScopeRef } from '@/types/guests/guest.types'

/** Invités d'un projet ou d'un espace autonome ; `enabled` à faux ne lance pas la requête. */
export const useGuestScope = (
  scope: GuestScopeRef,
  enabled: boolean = true,
): UseQueryResult<GuestScopeView, Error> =>
  useQuery<GuestScopeView, Error>({
    queryKey: GUEST_KEYS.scope(scope.kind, scope.id),
    queryFn: (): Promise<GuestScopeView> => fetchGuestScope(scope),
    enabled,
  })

/**
 * Vrai quand l'accès invité de l'instance est allumé, lu par la route des invités de la portée ; la requête ne part que
 * pour qui détient la clé (`holdsKey`). En attente ou en échec, la réponse est non.
 */
export const useGuestsOpen = (scope: GuestScopeRef, holdsKey: boolean): boolean =>
  useGuestScope(scope, holdsKey).data?.instanceEnabled === true

/** Interrupteur de la portée et retrait d'un partage ; la liste est relue après chaque écriture. */
export const useGuestScopeMutations = (scope: GuestScopeRef): GuestScopeMutations => {
  const client: QueryClient = useQueryClient()
  const key: readonly unknown[] = GUEST_KEYS.scope(scope.kind, scope.id)
  const store = (view: GuestScopeView): void => {
    client.setQueryData(key, view)
  }

  return {
    setSwitch: useMutation<GuestScopeView, Error, boolean>({
      mutationFn: (enabled: boolean): Promise<GuestScopeView> =>
        setGuestScopeSwitch(scope, enabled),
      onSuccess: store,
    }),
    revokeShare: useMutation<void, Error, GuestScopeShareView>({
      mutationFn: async (share: GuestScopeShareView): Promise<void> => {
        if (share.target.kind === 'page' && share.target.pageId !== null) {
          await revokePageGuestShare(share.target.pageId, share.id)
        } else if (scope.kind === 'project' && share.target.number !== null) {
          await revokeIssueGuestShare(scope.id, share.target.number, share.id)
        }
      },
      onSettled: (): Promise<void> => client.invalidateQueries({ queryKey: key }),
    }),
  }
}
