// -- Imports internes --
import { parseBoard, parseTargetStatusIds } from '@/schemas/planning/board.schemas'
import { parsePlanningIssue } from '@/schemas/planning/planning.schemas'
import { apiClient } from '@/services/api/client'
import type { Board, BoardFilters, BoardMoveInput } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import { placementBody } from '@/utils/placement.utils'

const projectPath = (projectId: string): string => `/projects/${encodeURIComponent(projectId)}`

/** Le tableau du projet, filtres compris. */
export const fetchBoard = async (projectId: string, filters: BoardFilters): Promise<Board> =>
  parseBoard(
    await apiClient.get<unknown>(`${projectPath(projectId)}/board`, {
      params: {
        assignee: filters.assignee,
        epic: filters.epic,
        type: filters.type,
        label: filters.label,
        q: filters.q,
        subtasks: filters.subtasks === true ? 'true' : undefined,
      },
    }),
  )

/** Déplace une carte : changement de colonne et de rang en une requête, décidée par le serveur. */
export const moveCard = async (projectId: string, input: BoardMoveInput): Promise<PlanningIssue> =>
  parsePlanningIssue(
    await apiClient.post<unknown>(`${projectPath(projectId)}/board/move`, {
      issueId: input.issueId,
      version: input.version,
      statusId: input.statusId,
      ...(input.confirmSubtasks === true ? { confirmSubtasks: true } : {}),
      ...(input.placement === undefined ? {} : placementBody(input.placement)),
    }),
  )

/** Statuts que la personne connectée peut atteindre depuis le statut actuel d'un ticket. */
export const fetchTargetStatusIds = async (projectId: string, number: number): Promise<string[]> =>
  parseTargetStatusIds(
    await apiClient.get<unknown>(`${projectPath(projectId)}/issues/${number}/transitions`),
  )
