// -- Imports internes --
import {
  parseStatus,
  parseTransition,
  parseType,
  parseWorkflow,
} from '@/schemas/workflow/workflow.schemas'
import { apiClient } from '@/services/api/client'
import type {
  DeleteStatusInput,
  IssueStatus,
  IssueType,
  NewStatusInput,
  NewTransitionInput,
  NewTypeInput,
  Transition,
  UpdateStatusInput,
  UpdateTransitionInput,
  UpdateTypeInput,
  Workflow,
} from '@/types/workflow/workflow.types'

const workflowPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/workflow`

const itemPath = (projectId: string, kind: string, id: string): string =>
  `${workflowPath(projectId)}/${kind}/${encodeURIComponent(id)}`

/** Types, statuts et transitions du projet. */
export const fetchWorkflow = async (projectId: string): Promise<Workflow> =>
  parseWorkflow(await apiClient.get<unknown>(workflowPath(projectId)))

export const createStatus = async (
  projectId: string,
  input: NewStatusInput,
): Promise<IssueStatus> =>
  parseStatus(await apiClient.post<unknown>(`${workflowPath(projectId)}/statuses`, input))

export const updateStatus = async (
  projectId: string,
  { id, change }: UpdateStatusInput,
): Promise<IssueStatus> =>
  parseStatus(await apiClient.patch<unknown>(itemPath(projectId, 'statuses', id), change))

/** Supprime un statut ; ses tickets passent au statut `moveTo`. */
export const deleteStatus = async (
  projectId: string,
  { id, moveTo }: DeleteStatusInput,
): Promise<void> => {
  await apiClient.delete<void>(itemPath(projectId, 'statuses', id), {
    params: moveTo === undefined ? undefined : { moveTo },
  })
}

export const createTransition = async (
  projectId: string,
  input: NewTransitionInput,
): Promise<Transition> =>
  parseTransition(await apiClient.post<unknown>(`${workflowPath(projectId)}/transitions`, input))

export const updateTransition = async (
  projectId: string,
  { id, change }: UpdateTransitionInput,
): Promise<Transition> =>
  parseTransition(await apiClient.patch<unknown>(itemPath(projectId, 'transitions', id), change))

export const deleteTransition = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(itemPath(projectId, 'transitions', id))
}

export const createType = async (projectId: string, input: NewTypeInput): Promise<IssueType> =>
  parseType(await apiClient.post<unknown>(`${workflowPath(projectId)}/types`, input))

export const updateType = async (
  projectId: string,
  { id, change }: UpdateTypeInput,
): Promise<IssueType> =>
  parseType(await apiClient.patch<unknown>(itemPath(projectId, 'types', id), change))

export const deleteType = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(itemPath(projectId, 'types', id))
}

/** Durée d'archivage automatique des tickets terminés, en jours ; nulle pour ne jamais archiver. */
export const setAutoArchive = async (projectId: string, days: number | null): Promise<void> => {
  await apiClient.put<void>(`${workflowPath(projectId)}/auto-archive`, { days })
}

/** Règle des limites d'en-cours : refuser le déplacement dans une colonne pleine (vrai), ou le signaler seulement. */
export const setWipBlocking = async (projectId: string, blocking: boolean): Promise<void> => {
  await apiClient.put<void>(`${workflowPath(projectId)}/wip-blocking`, { blocking })
}
