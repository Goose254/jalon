// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PROJECT_KEYS } from '@/services/projects/projectKeys'

/**
 * Mutation sur les projets : aucune mise à jour optimiste, le cache `projects` est invalidé quand le
 * serveur a répondu, réussite ou refus (l'état a pu changer).
 */
export const useProjectMutation = <Result, Variables = void>(
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: (): Promise<void> => queryClient.invalidateQueries({ queryKey: PROJECT_KEYS.all }),
  })
}
