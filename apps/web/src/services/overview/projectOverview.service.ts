// -- Imports internes --
import { parseProjectOverview } from '@/schemas/overview/projectOverview.schemas'
import { apiClient } from '@/services/api/client'
import type { ProjectOverview } from '@/types/overview/projectOverview.types'

/** Le tableau de bord de l'aperçu d'un projet. */
export const fetchProjectOverview = async (projectId: string): Promise<ProjectOverview> =>
  parseProjectOverview(
    await apiClient.get<unknown>(`/projects/${encodeURIComponent(projectId)}/overview`),
  )
