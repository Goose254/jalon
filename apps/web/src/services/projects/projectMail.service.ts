// -- Imports bibliothèques --
import type { ProjectMailSettingsInput, ProjectMailView } from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'

/** Clé de cache du courriel entrant d'un projet. */
export const projectMailKey = (projectId: string): readonly unknown[] => [
  'projects',
  'mail',
  projectId,
]

const path = (projectId: string): string => `/projects/${projectId}/mail`

/** Lit les réglages et l'adresse du projet ; l'adresse est nulle tant que l'instance n'en a pas. */
export const fetchProjectMail = (projectId: string): Promise<ProjectMailView> =>
  apiClient.get<ProjectMailView>(path(projectId))

export const saveProjectMail = (
  projectId: string,
  input: ProjectMailSettingsInput,
): Promise<ProjectMailView> => apiClient.put<ProjectMailView>(path(projectId), input)

/** Tire une nouvelle adresse : l'ancienne cesse aussitôt de mener au projet. */
export const regenerateProjectMail = (projectId: string): Promise<ProjectMailView> =>
  apiClient.post<ProjectMailView>(`${path(projectId)}/regenerate`)
