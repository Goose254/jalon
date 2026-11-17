// -- Imports bibliothèques --
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import type { SavedFilterMutations, UpdateFilterVariables } from '@/hooks/filters/types'
import { FILTER_KEYS } from '@/services/filters/filterKeys'
import {
  createSavedFilter,
  deleteSavedFilter,
  fetchSavedFilters,
  updateSavedFilter,
} from '@/services/filters/filters.service'
import type { CreateFilterInput, SavedFilter } from '@/types/filters/filters.types'

/** Filtres enregistrés visibles d'une liste : ceux d'un projet, ou ceux de la personne sans projet. */
export const useSavedFiltersQuery = (
  projectId: string | null,
): UseQueryResult<SavedFilter[], Error> =>
  useQuery<SavedFilter[], Error>({
    queryKey: FILTER_KEYS.list(projectId),
    queryFn: (): Promise<SavedFilter[]> => fetchSavedFilters(projectId),
  })

/** Création, modification et suppression : la liste est relue quand le serveur a répondu, réussite ou refus. */
export const useSavedFilterMutations = (): SavedFilterMutations => {
  const client: QueryClient = useQueryClient()
  const settle = (): Promise<void> => client.invalidateQueries({ queryKey: FILTER_KEYS.all })

  return {
    create: useMutation<SavedFilter, Error, CreateFilterInput>({
      mutationFn: createSavedFilter,
      onSettled: settle,
    }),
    update: useMutation<SavedFilter, Error, UpdateFilterVariables>({
      mutationFn: ({ id, change }: UpdateFilterVariables): Promise<SavedFilter> =>
        updateSavedFilter(id, change),
      onSettled: settle,
    }),
    remove: useMutation<void, Error, string>({
      mutationFn: deleteSavedFilter,
      onSettled: settle,
    }),
  }
}
