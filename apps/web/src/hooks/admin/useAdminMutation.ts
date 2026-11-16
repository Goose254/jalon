// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { AdminMutationOptions } from '@/hooks/admin/types'
import { ADMIN_KEYS } from '@/services/admin/adminKeys'

/**
 * Mutation d'administration : aucune mise à jour optimiste, le cache `admin` est invalidé quand le serveur
 * a répondu, réussite ou refus (l'état a pu changer). `secret` ne garde pas le résultat (un lien) en cache au-delà du composant qui l'affiche.
 */
export const useAdminMutation = <Result, Variables = void>(
  action: (variables: Variables) => Promise<Result>,
  { secret = false }: AdminMutationOptions = {},
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    gcTime: secret ? 0 : undefined,
    onSettled: (): Promise<void> => queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.all }),
  })
}
