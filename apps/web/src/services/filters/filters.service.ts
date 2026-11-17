// -- Imports internes --
import { parseSavedFilter, parseSavedFilters } from '@/schemas/filters/filters.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreateFilterInput,
  SavedFilter,
  UpdateFilterInput,
} from '@/types/filters/filters.types'

const filterPath = (id: string): string => `/filters/${encodeURIComponent(id)}`

/**
 * Filtres enregistrés visibles : sans projet, tous ceux de la personne et les partagés des projets qu'elle lit ;
 * avec un projet, ceux de ce projet et les siens sur tous les projets.
 */
export const fetchSavedFilters = async (projectId: string | null): Promise<SavedFilter[]> =>
  parseSavedFilters(await apiClient.get<unknown>('/filters', { params: { project: projectId } }))

export const createSavedFilter = async (input: CreateFilterInput): Promise<SavedFilter> =>
  parseSavedFilter(await apiClient.post<unknown>('/filters', input))

export const updateSavedFilter = async (
  id: string,
  change: UpdateFilterInput,
): Promise<SavedFilter> => parseSavedFilter(await apiClient.patch<unknown>(filterPath(id), change))

export const deleteSavedFilter = async (id: string): Promise<void> => {
  await apiClient.delete<void>(filterPath(id))
}
