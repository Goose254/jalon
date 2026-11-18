// -- Imports bibliothèques --
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { ConnectionMutations } from '@/hooks/gitlab/types'
import {
  createConnection,
  deleteConnection,
  fetchConnections,
  updateConnection,
} from '@/services/gitlab/connections.service'
import { GITLAB_KEYS } from '@/services/gitlab/gitlabKeys'
import type { GitlabConnection } from '@/types/gitlab/gitlab.types'

/** Connexions GitLab de l'instance. */
export const useConnectionsQuery = (): UseQueryResult<GitlabConnection[], Error> =>
  useQuery<GitlabConnection[], Error>({
    queryKey: GITLAB_KEYS.connections,
    queryFn: fetchConnections,
  })

/** Création, modification et suppression : aucune mise à jour optimiste, les listes se rechargent après la réponse. */
export const useConnectionMutations = (): ConnectionMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> => queryClient.invalidateQueries({ queryKey: GITLAB_KEYS.all })

  return {
    create: useMutation({ mutationFn: createConnection, onSettled: settle }),
    update: useMutation({ mutationFn: updateConnection, onSettled: settle }),
    remove: useMutation({ mutationFn: deleteConnection, onSettled: settle }),
  }
}
