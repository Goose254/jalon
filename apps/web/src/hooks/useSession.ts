// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { ApiClientError } from '@/services/api/client'
import { fetchSession, SESSION_QUERY_KEY } from '@/services/auth/session.service'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState, AuthUser } from '@/types/auth/auth.types'

/** Durée pendant laquelle la session en cache reste valide, en millisecondes. */
const SESSION_STALE_MS: number = 5 * 60 * 1000

/** Détermine si l'erreur est un 401 : aucune session valide. */
export const isUnauthorized = (error: unknown): boolean =>
  error instanceof ApiClientError && error.status === 401

/**
 * Interroge la session au chargement et tient le store d'authentification à jour : la personne est
 * enregistrée à la réponse, oubliée sur un 401.
 */
export const useSession = (): UseQueryResult<AuthUser, Error> => {
  const setUser = useAuthStore((state: AuthState): AuthState['setUser'] => state.setUser)
  const clear = useAuthStore((state: AuthState): AuthState['clear'] => state.clear)
  const query: UseQueryResult<AuthUser, Error> = useQuery<AuthUser, Error>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: fetchSession,
    retry: false,
    // Les gardes et la coque lisent la même réponse : pas de nouvelle demande à chaque montage.
    staleTime: SESSION_STALE_MS,
  })

  useEffect((): void => {
    if (isUnauthorized(query.error)) {
      clear()
    } else if (query.data) {
      setUser(query.data)
    }
  }, [query.data, query.error, setUser, clear])

  return query
}
