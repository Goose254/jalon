// -- Imports internes --
import {
  parseCreatedTicket,
  parseRecurrence,
  parseRecurrenceRuns,
  parseRecurrences,
} from '@/schemas/recurrences/recurrences.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreatedTicket,
  Recurrence,
  RecurrenceEnabledInput,
  RecurrenceInput,
  RecurrenceRun,
  UpdateRecurrenceInput,
} from '@/types/recurrences/recurrences.types'

const listPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/recurrences`

const itemPath = (projectId: string, id: string): string =>
  `${listPath(projectId)}/${encodeURIComponent(id)}`

/** Récurrences du projet, dans l'ordre de leur création. */
export const fetchRecurrences = async (projectId: string): Promise<Recurrence[]> =>
  parseRecurrences(await apiClient.get<unknown>(listPath(projectId)))

/** Dernières occurrences d'une récurrence, de la plus récente à la plus ancienne. */
export const fetchRecurrenceRuns = async (
  projectId: string,
  id: string,
): Promise<RecurrenceRun[]> =>
  parseRecurrenceRuns(await apiClient.get<unknown>(`${itemPath(projectId, id)}/runs`))

export const createRecurrence = async (
  projectId: string,
  input: RecurrenceInput,
): Promise<Recurrence> => parseRecurrence(await apiClient.post<unknown>(listPath(projectId), input))

export const updateRecurrence = async (
  projectId: string,
  { id, change }: UpdateRecurrenceInput,
): Promise<Recurrence> =>
  parseRecurrence(await apiClient.patch<unknown>(itemPath(projectId, id), change))

export const setRecurrenceEnabled = async (
  projectId: string,
  { id, enabled }: RecurrenceEnabledInput,
): Promise<Recurrence> =>
  parseRecurrence(await apiClient.put<unknown>(`${itemPath(projectId, id)}/enabled`, { enabled }))

/** Crée un ticket tout de suite, sans toucher au calendrier. */
export const runRecurrenceNow = async (projectId: string, id: string): Promise<CreatedTicket> =>
  parseCreatedTicket(await apiClient.post<unknown>(`${itemPath(projectId, id)}/run`))

export const deleteRecurrence = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(itemPath(projectId, id))
}
