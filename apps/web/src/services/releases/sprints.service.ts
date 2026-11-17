// -- Imports internes --
import { parseSprintChoices } from '@/schemas/releases/releases.schemas'
import { apiClient } from '@/services/api/client'
import type { SprintChoice } from '@/types/releases/releases.types'

/** Sprints du projet, de quoi proposer un choix à un ticket. */
export const fetchSprintChoices = async (projectId: string): Promise<SprintChoice[]> =>
  parseSprintChoices(
    await apiClient.get<unknown>(`/projects/${encodeURIComponent(projectId)}/sprints`),
  )
