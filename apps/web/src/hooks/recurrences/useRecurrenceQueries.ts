// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { RECURRENCE_KEYS } from '@/services/recurrences/recurrenceKeys'
import { fetchRecurrenceRuns, fetchRecurrences } from '@/services/recurrences/recurrences.service'
import type { Recurrence, RecurrenceRun } from '@/types/recurrences/recurrences.types'

/** Tickets récurrents du projet ; `enabled` à faux ne lance pas la requête. */
export const useRecurrencesQuery = (
  projectId: string,
  enabled: boolean = true,
): UseQueryResult<Recurrence[], Error> =>
  useQuery<Recurrence[], Error>({
    queryKey: RECURRENCE_KEYS.root(projectId),
    queryFn: (): Promise<Recurrence[]> => fetchRecurrences(projectId),
    enabled,
  })

/** Journal d'une récurrence ; aucune requête sans récurrence choisie. */
export const useRecurrenceRunsQuery = (
  projectId: string,
  id: string | null,
): UseQueryResult<RecurrenceRun[], Error> =>
  useQuery<RecurrenceRun[], Error>({
    queryKey: RECURRENCE_KEYS.runs(projectId, id ?? ''),
    queryFn: (): Promise<RecurrenceRun[]> => fetchRecurrenceRuns(projectId, id ?? ''),
    enabled: id !== null,
  })
