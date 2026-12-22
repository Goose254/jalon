// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { RecurrenceMutations } from '@/hooks/recurrences/types'
import { RECURRENCE_KEYS } from '@/services/recurrences/recurrenceKeys'
import {
  createRecurrence,
  deleteRecurrence,
  runRecurrenceNow,
  setRecurrenceEnabled,
  updateRecurrence,
} from '@/services/recurrences/recurrences.service'
import type {
  CreatedTicket,
  Recurrence,
  RecurrenceEnabledInput,
  RecurrenceInput,
  UpdateRecurrenceInput,
} from '@/types/recurrences/recurrences.types'

/** Mutation sur les récurrences : aucune mise à jour optimiste, la liste est rechargée quand le serveur a répondu. */
const useRecurrenceMutation = <Result, Variables>(
  projectId: string,
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: async (): Promise<void> => {
      await queryClient.invalidateQueries({ queryKey: RECURRENCE_KEYS.root(projectId) })
    },
  })
}

/** Création, modification, activation, création d'un ticket à la demande et suppression. */
export const useRecurrenceMutations = (projectId: string): RecurrenceMutations => ({
  create: useRecurrenceMutation(projectId, (input: RecurrenceInput): Promise<Recurrence> =>
    createRecurrence(projectId, input),
  ),
  update: useRecurrenceMutation(projectId, (input: UpdateRecurrenceInput): Promise<Recurrence> =>
    updateRecurrence(projectId, input),
  ),
  setEnabled: useRecurrenceMutation(
    projectId,
    (input: RecurrenceEnabledInput): Promise<Recurrence> => setRecurrenceEnabled(projectId, input),
  ),
  runNow: useRecurrenceMutation(projectId, (id: string): Promise<CreatedTicket> =>
    runRecurrenceNow(projectId, id),
  ),
  remove: useRecurrenceMutation(projectId, (id: string): Promise<void> =>
    deleteRecurrence(projectId, id),
  ),
})
