// -- Imports bibliothèques --
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { invalidatePlanning } from '@/hooks/planning/invalidate'
import type {
  CompleteSprintVariables,
  SprintMutations,
  StartSprintVariables,
  UpdateSprintVariables,
} from '@/hooks/planning/types'
import {
  completeSprint,
  createSprint,
  deleteSprint,
  reorderSprints,
  setSprintsEnabled,
  startSprint,
  updateSprint,
} from '@/services/planning/sprints.service'
import { PROJECT_KEYS } from '@/services/projects/projectKeys'
import type { Sprint, SprintInput } from '@/types/planning/sprints.types'

/** Création, modification, ordre, démarrage, clôture et suppression des sprints, et l'option du projet. Aucune mise à jour optimiste : le serveur relu fait foi. */
export const useSprintMutations = (projectId: string): SprintMutations => {
  const client: QueryClient = useQueryClient()
  const settle = (): Promise<void> => invalidatePlanning(client, projectId)

  return {
    create: useMutation<Sprint, Error, SprintInput>({
      mutationFn: (input: SprintInput): Promise<Sprint> => createSprint(projectId, input),
      onSettled: settle,
    }),
    update: useMutation<Sprint, Error, UpdateSprintVariables>({
      mutationFn: ({ sprintId, input }: UpdateSprintVariables): Promise<Sprint> =>
        updateSprint(projectId, sprintId, input),
      onSettled: settle,
    }),
    remove: useMutation<void, Error, string>({
      mutationFn: (sprintId: string): Promise<void> => deleteSprint(projectId, sprintId),
      onSettled: settle,
    }),
    reorder: useMutation<Sprint[], Error, string[]>({
      mutationFn: (ids: string[]): Promise<Sprint[]> => reorderSprints(projectId, ids),
      onSettled: settle,
    }),
    start: useMutation<Sprint, Error, StartSprintVariables>({
      mutationFn: ({ sprintId, startDate, endDate }: StartSprintVariables): Promise<Sprint> =>
        startSprint(projectId, sprintId, startDate, endDate),
      onSettled: settle,
    }),
    complete: useMutation<Sprint, Error, CompleteSprintVariables>({
      mutationFn: ({ sprintId, moveTo }: CompleteSprintVariables): Promise<Sprint> =>
        completeSprint(projectId, sprintId, moveTo),
      onSettled: settle,
    }),
    setEnabled: useMutation<void, Error, boolean>({
      mutationFn: (enabled: boolean): Promise<void> => setSprintsEnabled(projectId, enabled),
      onSettled: async (): Promise<void> => {
        await Promise.all([
          settle(),
          client.invalidateQueries({ queryKey: PROJECT_KEYS.detail(projectId) }),
        ])
      },
    }),
  }
}
