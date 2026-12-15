// -- Imports bibliothèques --
import type { ProjectMailSettingsInput, ProjectMailView } from '@jalon/shared'
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { ProjectMailMutations } from '@/hooks/projects/types'
import {
  fetchProjectMail,
  projectMailKey,
  regenerateProjectMail,
  saveProjectMail,
} from '@/services/projects/projectMail.service'

/** Courriel entrant d'un projet ; `enabled` faux sans le droit de le gérer. */
export const useProjectMailQuery = (
  projectId: string,
  enabled: boolean,
): UseQueryResult<ProjectMailView, Error> =>
  useQuery<ProjectMailView, Error>({
    queryKey: projectMailKey(projectId),
    queryFn: (): Promise<ProjectMailView> => fetchProjectMail(projectId),
    enabled,
  })

/** Écriture des réglages et régénération de l'adresse ; la réponse remplace la vue en cache. */
export const useProjectMailMutations = (projectId: string): ProjectMailMutations => {
  const queryClient = useQueryClient()
  const store = (view: ProjectMailView): void => {
    queryClient.setQueryData(projectMailKey(projectId), view)
  }

  return {
    save: useMutation({
      mutationFn: (input: ProjectMailSettingsInput): Promise<ProjectMailView> =>
        saveProjectMail(projectId, input),
      onSuccess: store,
    }),
    regenerate: useMutation({
      mutationFn: (): Promise<ProjectMailView> => regenerateProjectMail(projectId),
      onSuccess: store,
    }),
  }
}
