// -- Imports internes --
import { parsePlanningIssue } from '@/schemas/planning/planning.schemas'
import { apiClient } from '@/services/api/client'
import type { PlanningIssue, RankInput } from '@/types/planning/planning.types'
import { placementBody } from '@/utils/placement.utils'

/** Classe un ticket avant ou après un autre, ou tout en haut ou tout en bas. */
export const rankIssue = async (projectId: string, input: RankInput): Promise<PlanningIssue> =>
  parsePlanningIssue(
    await apiClient.post<unknown>(`/projects/${encodeURIComponent(projectId)}/issues/rank`, {
      issueId: input.issueId,
      version: input.version,
      ...placementBody(input.placement),
    }),
  )
