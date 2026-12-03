// -- Imports internes --
import { parseActivityPage } from '@/schemas/overview/activity.schemas'
import { apiClient } from '@/services/api/client'
import type { ActivityFilters, ActivityPage } from '@/types/overview/activity.types'

/** Événements demandés par page du flux. */
export const ACTIVITY_PAGE_SIZE: number = 20

/** Une page du flux d'un projet, ou de tous les projets lus quand `projectId` est nul. */
export const fetchActivity = async (
  projectId: string | null,
  filters: ActivityFilters,
  cursor: string | null,
): Promise<ActivityPage> =>
  parseActivityPage(
    await apiClient.get<unknown>(
      projectId === null ? '/activity' : `/projects/${encodeURIComponent(projectId)}/activity`,
      {
        params: {
          limit: ACTIVITY_PAGE_SIZE,
          kind: filters.kinds,
          ...(filters.actorId === null ? {} : { actor: filters.actorId }),
          ...(cursor === null ? {} : { cursor }),
        },
      },
    ),
  )
