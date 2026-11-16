// -- Imports bibliothèques --
import { useNavigate, type NavigateFunction } from 'react-router'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { ROUTES } from '@/router/constants'
import { SESSION_QUERY_KEY, signOut } from '@/services/auth/session.service'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'

/** Ferme la session puis renvoie vers la connexion ; la session est oubliée côté interface même si l'appel échoue. */
export const useSignOut = (): (() => Promise<void>) => {
  const navigate: NavigateFunction = useNavigate()
  const queryClient: QueryClient = useQueryClient()
  const clear = useAuthStore((state: AuthState): AuthState['clear'] => state.clear)

  return async (): Promise<void> => {
    try {
      await signOut()
    } catch {
      // Un 401 ou une panne réseau : la session locale n'a plus de valeur, la connexion décidera.
    }
    clear()
    queryClient.removeQueries({ queryKey: SESSION_QUERY_KEY })
    await navigate(ROUTES.signIn, { replace: true })
  }
}
