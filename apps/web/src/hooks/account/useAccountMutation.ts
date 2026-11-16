// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { AccountMutationOptions } from '@/hooks/account/types'
import { ACCOUNT_KEYS } from '@/services/account/accountKeys'

/**
 * Mutation sur le compte : aucune mise à jour optimiste, le cache `account` est invalidé quand le serveur a
 * répondu, réussite ou refus (l'état a pu changer). `secret` ne garde ni la saisie ni le résultat en cache
 * au-delà du composant qui les porte.
 */
export const useAccountMutation = <Result, Variables = void>(
  action: (variables: Variables) => Promise<Result>,
  { secret = false }: AccountMutationOptions = {},
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    gcTime: secret ? 0 : undefined,
    onSettled: (): Promise<void> => queryClient.invalidateQueries({ queryKey: ACCOUNT_KEYS.all }),
  })
}
