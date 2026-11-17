// -- Imports internes --
import { parseEpicPage, parseRoadmap } from '@/schemas/releases/releases.schemas'
import { apiClient } from '@/services/api/client'
import type { EpicPage, Roadmap } from '@/types/releases/releases.types'

const projectPath = (projectId: string): string => `/projects/${encodeURIComponent(projectId)}`

/** Epics du projet avec leur avancement. */
export const fetchEpicProgress = async (projectId: string): Promise<EpicPage> =>
  parseEpicPage(await apiClient.get<unknown>(`${projectPath(projectId)}/epics`))

/** Epics et versions datés, pour la feuille de route. */
export const fetchRoadmap = async (projectId: string): Promise<Roadmap> =>
  parseRoadmap(await apiClient.get<unknown>(`${projectPath(projectId)}/roadmap`))
