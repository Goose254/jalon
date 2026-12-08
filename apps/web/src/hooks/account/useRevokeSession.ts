// -- Imports bibliothèques --
import { useNavigate, type NavigateFunction } from 'react-router'
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { ROUTES } from '@/router/constants'
import { ACCOUNT_KEYS } from '@/services/account/accountKeys'
import { revokeSession } from '@/services/account/sessions.service'
import { SESSION_QUERY_KEY } from '@/services/auth/session.service'
import { useAuthStore } from '@/store/useAuthStore'
import type { AccountSession } from '@/types/account/sessions.types'
import type { AuthState } from '@/types/auth/auth.types'
import { clearReturnTo } from '@/utils/returnTo.utils'

/**
 * Ferme une session de la liste. Fermer la session courante est une déconnexion : la personne est oubliée
 * côté interface et renvoyée à la connexion. Fermer une autre session recharge les données du compte.
 */
export const useRevokeSession = (): UseMutationResult<void, Error, AccountSession> => {
  const queryClient: QueryClient = useQueryClient()
  const navigate: NavigateFunction = useNavigate()
  const clear = useAuthStore((state: AuthState): AuthState['clear'] => state.clear)

  return useMutation<void, Error, AccountSession>({
    mutationFn: (session: AccountSession): Promise<void> => revokeSession(session.ref),
    onSuccess: async (_result: void, session: AccountSession): Promise<void> => {
      if (!session.current) {
        await queryClient.invalidateQueries({ queryKey: ACCOUNT_KEYS.sessions })

        return
      }
      clear()
      queryClient.removeQueries({ queryKey: SESSION_QUERY_KEY })
      queryClient.removeQueries({ queryKey: ACCOUNT_KEYS.all })
      clearReturnTo()
      await navigate(ROUTES.signIn, { replace: true })
    },
  })
}
