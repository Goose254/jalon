// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { TimeMutations } from '@/hooks/time/types'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import {
  createWorkLog,
  deleteWorkLog,
  setEstimate,
  updateWorkLog,
} from '@/services/time/time.service'
import { TIME_KEYS } from '@/services/time/timeKeys'
import type { TicketTime, WorkLog, WorkLogChange, WorkLogInput } from '@/types/time/time.types'

/**
 * Mutation sur le temps d'un ticket : aucune mise à jour optimiste. Le temps du ticket, son historique et les rapports
 * de temps du projet sont relus quand le serveur a répondu ; tous les tickets du projet relisent leur temps, le parent
 * d'une sous-tâche compris.
 */
const useTimeMutation = <Result, Variables>(
  projectId: string,
  number: number,
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: async (): Promise<void> => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: TIME_KEYS.tickets(projectId) }),
        queryClient.invalidateQueries({ queryKey: ISSUE_KEYS.history(projectId, number) }),
        queryClient.invalidateQueries({ queryKey: TIME_KEYS.reports(projectId) }),
      ])
    },
  })
}

/** Saisir, modifier, supprimer une saisie, et poser l'estimation du ticket. */
export const useTimeMutations = (projectId: string, number: number): TimeMutations => ({
  create: useTimeMutation(projectId, number, (input: WorkLogInput): Promise<WorkLog> =>
    createWorkLog(projectId, number, input),
  ),
  update: useTimeMutation(projectId, number, (input: WorkLogChange): Promise<WorkLog> =>
    updateWorkLog(projectId, number, input),
  ),
  remove: useTimeMutation(projectId, number, (id: string): Promise<void> =>
    deleteWorkLog(projectId, number, id),
  ),
  estimate: useTimeMutation(projectId, number, (minutes: number | null): Promise<TicketTime> =>
    setEstimate(projectId, number, minutes),
  ),
})
