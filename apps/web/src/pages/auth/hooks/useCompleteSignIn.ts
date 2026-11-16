// -- Imports bibliothèques --
import { useNavigate, type NavigateFunction } from 'react-router'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { ROUTES } from '@/router/constants'
import { fetchSession, SESSION_QUERY_KEY } from '@/services/auth/session.service'

/**
 * Renvoie la fonction qui conclut une connexion : relit la session puis ouvre l'accueil. La relecture passe
 * avant la navigation, sinon la garde des routes privées lirait encore l'ancien 401 et renverrait à la connexion.
 */
export const useCompleteSignIn = (): (() => Promise<void>) => {
  const queryClient: QueryClient = useQueryClient()
  const navigate: NavigateFunction = useNavigate()

  return async (): Promise<void> => {
    try {
      await queryClient.query({
        queryKey: SESSION_QUERY_KEY,
        queryFn: fetchSession,
        staleTime: 0,
      })
    } catch {
      // La garde de l'accueil relit la session et affiche l'échec le cas échéant.
    }
    void navigate(ROUTES.home, { replace: true })
  }
}
