// -- Imports internes --
import { parseFields, parseWorkflow } from '@/schemas/issues/definitions.schemas'
import { apiClient } from '@/services/api/client'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'

const projectPath = (projectId: string): string => `/projects/${encodeURIComponent(projectId)}`

/** Types, statuts et transitions du projet. */
export const fetchWorkflow = async (projectId: string): Promise<Workflow> =>
  parseWorkflow(await apiClient.get<unknown>(`${projectPath(projectId)}/workflow`))

/** Champs personnalisés du projet, archivés compris. */
export const fetchFields = async (projectId: string): Promise<FieldDefinition[]> =>
  parseFields(await apiClient.get<unknown>(`${projectPath(projectId)}/fields`))
