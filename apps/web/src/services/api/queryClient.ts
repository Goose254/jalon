// -- Imports bibliothèques --
import { QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { ApiClientError } from '@/services/api/client'

// Les refus d'accès (401, 403) et les ressources absentes (404) ne se règlent pas en réessayant.
const MAX_RETRIES: number = 2

export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount: number, error: Error): boolean =>
        !(error instanceof ApiClientError && [401, 403, 404].includes(error.status)) &&
        failureCount < MAX_RETRIES,
      refetchOnWindowFocus: false,
    },
  },
})
