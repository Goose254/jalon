// -- Imports internes --
import {
  parseSprint,
  parseSprintList,
  parseSprintReport,
  parseSprints,
} from '@/schemas/planning/sprints.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CompleteDestination,
  Sprint,
  SprintInput,
  SprintList,
  SprintReport,
} from '@/types/planning/sprints.types'

const sprintsPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/sprints`

const sprintPath = (projectId: string, sprintId: string): string =>
  `${sprintsPath(projectId)}/${encodeURIComponent(sprintId)}`

export const fetchSprints = async (projectId: string): Promise<SprintList> =>
  parseSprintList(await apiClient.get<unknown>(sprintsPath(projectId)))

export const fetchSprintReport = async (
  projectId: string,
  sprintId: string,
): Promise<SprintReport> =>
  parseSprintReport(await apiClient.get<unknown>(`${sprintPath(projectId, sprintId)}/report`))

export const createSprint = async (projectId: string, input: SprintInput): Promise<Sprint> =>
  parseSprint(await apiClient.post<unknown>(sprintsPath(projectId), input))

export const updateSprint = async (
  projectId: string,
  sprintId: string,
  input: Partial<SprintInput>,
): Promise<Sprint> =>
  parseSprint(await apiClient.patch<unknown>(sprintPath(projectId, sprintId), input))

export const deleteSprint = async (projectId: string, sprintId: string): Promise<void> => {
  await apiClient.delete<void>(sprintPath(projectId, sprintId))
}

export const reorderSprints = async (projectId: string, ids: string[]): Promise<Sprint[]> =>
  parseSprints(await apiClient.put<unknown>(`${sprintsPath(projectId)}/order`, { ids }))

export const setSprintsEnabled = async (projectId: string, enabled: boolean): Promise<void> => {
  await apiClient.put<unknown>(`${sprintsPath(projectId)}/enabled`, { enabled })
}

export const startSprint = async (
  projectId: string,
  sprintId: string,
  startDate: string,
  endDate: string,
): Promise<Sprint> =>
  parseSprint(
    await apiClient.post<unknown>(`${sprintPath(projectId, sprintId)}/start`, {
      startDate,
      endDate,
    }),
  )

export const completeSprint = async (
  projectId: string,
  sprintId: string,
  moveTo: CompleteDestination,
): Promise<Sprint> =>
  parseSprint(
    await apiClient.post<unknown>(`${sprintPath(projectId, sprintId)}/complete`, { moveTo }),
  )

/** Met des tickets dans un sprint ; un ticket d'un autre sprint en change. */
export const addSprintIssues = async (
  projectId: string,
  sprintId: string,
  issueIds: string[],
): Promise<Sprint> =>
  parseSprint(
    await apiClient.post<unknown>(`${sprintPath(projectId, sprintId)}/issues`, { issueIds }),
  )

/** Remet des tickets du sprint au backlog. */
export const removeSprintIssues = async (
  projectId: string,
  sprintId: string,
  issueIds: string[],
): Promise<Sprint> =>
  parseSprint(
    await apiClient.post<unknown>(`${sprintPath(projectId, sprintId)}/issues/remove`, {
      issueIds,
    }),
  )
