// -- Imports internes --
import { parseAutomation, parseAutomations } from '@/schemas/gitlab/gitlab.schemas'
import { apiClient } from '@/services/api/client'
import type {
  AutomationList,
  GitlabAutomation,
  NewAutomationInput,
  UpdateAutomationInput,
} from '@/types/gitlab/gitlab.types'

const base = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/gitlab/automations`

/** Règles d'automatisation du projet et dépôts auxquels elles peuvent se rattacher. */
export const fetchAutomations = async (projectId: string): Promise<AutomationList> =>
  parseAutomations(await apiClient.get<unknown>(base(projectId)))

export const createAutomation = async (
  projectId: string,
  input: NewAutomationInput,
): Promise<GitlabAutomation> =>
  parseAutomation(await apiClient.post<unknown>(base(projectId), input))

export const updateAutomation = async (
  projectId: string,
  { id, change }: UpdateAutomationInput,
): Promise<GitlabAutomation> =>
  parseAutomation(
    await apiClient.patch<unknown>(`${base(projectId)}/${encodeURIComponent(id)}`, change),
  )

export const deleteAutomation = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(`${base(projectId)}/${encodeURIComponent(id)}`)
}
