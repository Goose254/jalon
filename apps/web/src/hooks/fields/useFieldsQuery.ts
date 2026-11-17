// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { FIELD_KEYS } from '@/services/fields/fieldKeys'
import { fetchFields } from '@/services/fields/fields.service'
import type { CustomField } from '@/types/fields/fields.types'

/** Champs du projet, archivés compris. */
export const useFieldsQuery = (projectId: string): UseQueryResult<CustomField[], Error> =>
  useQuery<CustomField[], Error>({
    queryKey: FIELD_KEYS.root(projectId),
    queryFn: (): Promise<CustomField[]> => fetchFields(projectId),
  })
