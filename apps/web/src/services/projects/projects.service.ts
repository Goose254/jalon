// -- Imports internes --
import { parseProject, parseProjects } from '@/schemas/projects/projects.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreateProjectInput,
  Project,
  ProjectStateFilter,
  UpdateProjectInput,
} from '@/types/projects/projects.types'

const ARCHIVED_PARAM: Record<ProjectStateFilter, string> = {
  active: 'false',
  archived: 'true',
  all: 'all',
}

const projectPath = (id: string): string => `/projects/${encodeURIComponent(id)}`

/** Projets que la personne lit, actifs, archivés ou tous. */
export const fetchProjects = async (state: ProjectStateFilter): Promise<Project[]> =>
  parseProjects(
    await apiClient.get<unknown>('/projects', { params: { archived: ARCHIVED_PARAM[state] } }),
  )

/** Un projet ; un 404 vaut pour un projet inconnu comme pour un projet illisible. */
export const fetchProject = async (id: string): Promise<Project> =>
  parseProject(await apiClient.get<unknown>(projectPath(id)))

export const createProject = async (input: CreateProjectInput): Promise<Project> =>
  parseProject(await apiClient.post<unknown>('/projects', input))

export const updateProject = async (id: string, input: UpdateProjectInput): Promise<Project> =>
  parseProject(await apiClient.patch<unknown>(projectPath(id), input))

export const archiveProject = async (id: string): Promise<Project> =>
  parseProject(await apiClient.post<unknown>(`${projectPath(id)}/archive`))

export const restoreProject = async (id: string): Promise<Project> =>
  parseProject(await apiClient.post<unknown>(`${projectPath(id)}/restore`))
