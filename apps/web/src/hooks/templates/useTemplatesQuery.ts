// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { TEMPLATE_KEYS } from '@/services/templates/templateKeys'
import { fetchTemplates } from '@/services/templates/templates.service'
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Modèles de ticket du projet, dans l'ordre ; `enabled` à faux ne lance pas la requête. */
export const useTemplatesQuery = (
  projectId: string,
  enabled: boolean = true,
): UseQueryResult<IssueTemplate[], Error> =>
  useQuery<IssueTemplate[], Error>({
    queryKey: TEMPLATE_KEYS.root(projectId),
    queryFn: (): Promise<IssueTemplate[]> => fetchTemplates(projectId),
    enabled,
  })
