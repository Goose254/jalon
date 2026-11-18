// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PAGE_KEYS, SPACE_KEYS } from '@/services/spaces/spaceKeys'

/**
 * Mutation sur les espaces et les pages : aucune mise à jour optimiste, les caches `spaces` et `pages` sont
 * invalidés quand le serveur a répondu, réussite ou refus (l'état a pu changer).
 */
export const useSpaceMutation = <Result, Variables = void>(
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: async (): Promise<void> => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: SPACE_KEYS.all }),
        queryClient.invalidateQueries({ queryKey: PAGE_KEYS.all }),
      ])
    },
  })
}
