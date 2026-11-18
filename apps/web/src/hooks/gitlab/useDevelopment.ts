// -- Imports bibliothèques --
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { DevelopmentMutations } from '@/hooks/gitlab/types'
import {
  createBranch,
  createMergeRequest,
  fetchDevelopment,
} from '@/services/gitlab/development.service'
import { GITLAB_KEYS } from '@/services/gitlab/gitlabKeys'
import type {
  CreatedBranch,
  CreatedMergeRequest,
  Development,
  NewBranchInput,
  NewMergeRequestInput,
} from '@/types/gitlab/gitlab.types'

/** Panneau de développement d'un ticket : sans nouvelle tentative, un refus de lecture cache simplement l'onglet. */
export const useDevelopmentQuery = (
  projectId: string,
  number: number,
): UseQueryResult<Development, Error> =>
  useQuery<Development, Error>({
    queryKey: GITLAB_KEYS.development(projectId, number),
    queryFn: (): Promise<Development> => fetchDevelopment(projectId, number),
    retry: false,
  })

/** Création d'une branche ou d'une demande de fusion : le panneau se recharge après la réponse. */
export const useDevelopmentMutations = (
  projectId: string,
  number: number,
): DevelopmentMutations => {
  const queryClient = useQueryClient()
  const settle = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: GITLAB_KEYS.development(projectId, number) })

  return {
    createBranch: useMutation({
      mutationFn: (input: NewBranchInput): Promise<CreatedBranch> =>
        createBranch(projectId, number, input),
      onSettled: settle,
    }),
    createMergeRequest: useMutation({
      mutationFn: (input: NewMergeRequestInput): Promise<CreatedMergeRequest> =>
        createMergeRequest(projectId, number, input),
      onSettled: settle,
    }),
  }
}
