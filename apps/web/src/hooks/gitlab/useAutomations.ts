// -- Imports bibliothèques --
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { AutomationMutations } from '@/hooks/gitlab/types'
import {
  createAutomation,
  deleteAutomation,
  fetchAutomations,
  updateAutomation,
} from '@/services/gitlab/automations.service'
import { GITLAB_KEYS } from '@/services/gitlab/gitlabKeys'
import type {
  AutomationList,
  GitlabAutomation,
  NewAutomationInput,
  UpdateAutomationInput,
} from '@/types/gitlab/gitlab.types'

/** Règles d'automatisation du projet, lisibles par tout membre. */
export const useAutomationsQuery = (projectId: string): UseQueryResult<AutomationList, Error> =>
  useQuery<AutomationList, Error>({
    queryKey: GITLAB_KEYS.automations(projectId),
    queryFn: (): Promise<AutomationList> => fetchAutomations(projectId),
  })

/** Création, réglage et suppression des règles : les règles se rechargent après la réponse. */
export const useAutomationMutations = (projectId: string): AutomationMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: GITLAB_KEYS.automations(projectId) })

  return {
    create: useMutation({
      mutationFn: (input: NewAutomationInput): Promise<GitlabAutomation> =>
        createAutomation(projectId, input),
      onSettled: settle,
    }),
    update: useMutation({
      mutationFn: (input: UpdateAutomationInput): Promise<GitlabAutomation> =>
        updateAutomation(projectId, input),
      onSettled: settle,
    }),
    remove: useMutation({
      mutationFn: (id: string): Promise<void> => deleteAutomation(projectId, id),
      onSettled: settle,
    }),
  }
}
