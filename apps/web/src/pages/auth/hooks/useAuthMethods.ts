// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { AUTH_METHODS_QUERY_KEY, fetchAuthMethods } from '@/services/auth/login.service'
import type { AuthMethods } from '@/types/auth/login.types'

/** Durée de validité des méthodes de connexion en cache, en millisecondes. */
const METHODS_STALE_MS: number = 60 * 1000

/** Méthodes de connexion offertes par l'instance. */
export const useAuthMethods = (): UseQueryResult<AuthMethods, Error> =>
  useQuery<AuthMethods, Error>({
    queryKey: AUTH_METHODS_QUERY_KEY,
    queryFn: fetchAuthMethods,
    retry: false,
    staleTime: METHODS_STALE_MS,
  })
