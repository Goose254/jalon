// -- Imports bibliothèques --
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { ACCOUNT_KEYS } from '@/services/account/accountKeys'
import {
  confirmEmailChange,
  requestEmailChange,
  updatePreferences,
  updateProfile,
} from '@/services/account/profile.service'
import { SESSION_QUERY_KEY } from '@/services/auth/session.service'
import type {
  AccountPreferences,
  AccountProfile,
  EmailChangeRequest,
  PreferencesChange,
  ProfileChange,
} from '@/types/account/profile.types'

/** La session porte le nom, la couleur et les préférences que la coque affiche : elle est relue après chaque écriture. */
const refreshSession = (client: QueryClient): Promise<void> =>
  client.invalidateQueries({ queryKey: SESSION_QUERY_KEY })

/** Change le profil ; la réponse du serveur remplace la copie en cache et la coque relit la personne. */
export const useUpdateProfile = (): UseMutationResult<AccountProfile, Error, ProfileChange> => {
  const client: QueryClient = useQueryClient()

  return useMutation<AccountProfile, Error, ProfileChange>({
    mutationFn: updateProfile,
    onSuccess: (saved: AccountProfile): Promise<void> => {
      client.setQueryData(ACCOUNT_KEYS.profile, saved)

      return refreshSession(client)
    },
  })
}

/** Change les préférences d'affichage ; la coque les applique dès que la session est relue. */
export const useUpdateDisplayPreferences = (): UseMutationResult<
  AccountPreferences,
  Error,
  PreferencesChange
> => {
  const client: QueryClient = useQueryClient()

  return useMutation<AccountPreferences, Error, PreferencesChange>({
    mutationFn: updatePreferences,
    onSuccess: (): Promise<void> => refreshSession(client),
  })
}

/** Demande le changement d'adresse ; le mot de passe saisi ne reste pas en cache. */
export const useRequestEmailChange = (): UseMutationResult<void, Error, EmailChangeRequest> =>
  useMutation<void, Error, EmailChangeRequest>({ mutationFn: requestEmailChange, gcTime: 0 })

/** Confirme le changement d'adresse ; la personne et son profil sont relus ensuite. */
export const useConfirmEmailChange = (): UseMutationResult<void, Error, string> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, string>({
    mutationFn: confirmEmailChange,
    gcTime: 0,
    onSuccess: async (): Promise<void> => {
      await client.invalidateQueries({ queryKey: ACCOUNT_KEYS.all })
      await refreshSession(client)
    },
  })
}
