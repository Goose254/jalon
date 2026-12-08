// -- Imports bibliothèques --
import { useNavigate, type NavigateFunction } from 'react-router'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { ROUTES } from '@/router/constants'
import { signOut } from '@/services/auth/session.service'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import { forgetConsentReturn } from '@/utils/consentReturn.utils'
import { clearReturnTo } from '@/utils/returnTo.utils'

/**
 * Ferme la session puis renvoie vers la connexion ; la session est oubliée côté interface même si l'appel échoue.
 * Tout le cache des requêtes est vidé, la demande d'assistant et la page à reprendre oubliées : rien de ce que la
 * personne lisait ou faisait ne doit rester pour la suivante.
 */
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
    queryClient.clear()
    forgetConsentReturn()
    clearReturnTo()
    await navigate(ROUTES.signIn, { replace: true })
  }
}
