// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { OVERVIEW_KEYS } from '@/services/overview/overviewKeys'
import { fetchProjectOverview } from '@/services/overview/projectOverview.service'
import type { ProjectOverview } from '@/types/overview/projectOverview.types'

/** Le tableau de bord de l'aperçu, relu à chaque ouverture de l'onglet ; un échec n'est pas réessayé seul, l'écran le propose. */
export const useProjectOverviewQuery = (
  projectId: string,
): UseQueryResult<ProjectOverview, Error> =>
  useQuery<ProjectOverview, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'overview', null),
    queryFn: (): Promise<ProjectOverview> => fetchProjectOverview(projectId),
    retry: false,
  })
