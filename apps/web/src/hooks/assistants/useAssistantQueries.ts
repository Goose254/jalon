// -- Imports bibliothèques --
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { ASSISTANT_KEYS } from '@/services/assistants/assistantKeys'
import {
  fetchMyAssistants,
  fetchUserAssistants,
  revokeMyAssistant,
  revokeUserAssistant,
} from '@/services/assistants/assistants.service'
import type { ConnectedAssistant, MyAssistants } from '@/types/assistants/assistants.types'

/** Assistants connectés au compte de la personne connectée, et l'état du réglage de l'instance. */
export const useMyAssistants = (enabled: boolean = true): UseQueryResult<MyAssistants, Error> =>
  useQuery<MyAssistants, Error>({
    queryKey: ASSISTANT_KEYS.mine,
    queryFn: fetchMyAssistants,
    enabled,
  })

/** Assistants connectés d'un compte, pour l'administration. */
export const useUserAssistants = (userId: string): UseQueryResult<ConnectedAssistant[], Error> =>
  useQuery<ConnectedAssistant[], Error>({
    queryKey: ASSISTANT_KEYS.ofUser(userId),
    queryFn: (): Promise<ConnectedAssistant[]> => fetchUserAssistants(userId),
  })

/**
 * Révoque un assistant : du compte de la personne connectée, ou, avec `userId`, d'un compte administré. La liste est
 * relue que le serveur ait accepté ou refusé : l'état a pu changer.
 */
export const useRevokeAssistant = (
  userId?: string,
): UseMutationResult<void, Error, ConnectedAssistant> => {
  const queryClient: QueryClient = useQueryClient()

  return useMutation<void, Error, ConnectedAssistant>({
    mutationFn: (assistant: ConnectedAssistant): Promise<void> =>
      userId === undefined
        ? revokeMyAssistant(assistant.id)
        : revokeUserAssistant(userId, assistant.id),
    onSettled: (): Promise<void> =>
      queryClient.invalidateQueries({
        queryKey: userId === undefined ? ASSISTANT_KEYS.mine : ASSISTANT_KEYS.ofUser(userId),
      }),
  })
}
