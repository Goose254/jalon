// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { DEFINITION_KEYS, ISSUE_KEYS } from '@/services/issues/issueKeys'

/**
 * Mutation sur le workflow : aucune mise à jour optimiste. Les définitions du workflow, les champs (ils
 * portent des types) et les tickets (un statut supprimé déplace les siens) sont rechargés quand le serveur
 * a répondu, réussite ou refus. Les clés sont celles des écrans de tickets, dont les réglages s'étendent.
 */
export const useWorkflowMutation = <Result, Variables = void>(
  projectId: string,
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: async (): Promise<void> => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: DEFINITION_KEYS.workflow(projectId) }),
        queryClient.invalidateQueries({ queryKey: DEFINITION_KEYS.fields(projectId) }),
        queryClient.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) }),
      ])
    },
  })
}
