// -- Imports internes --
import { parseTemplate, parseTemplates } from '@/schemas/templates/templates.schemas'
import { apiClient } from '@/services/api/client'
import type {
  IssueTemplate,
  TemplateDefaultInput,
  TemplateInput,
  UpdateTemplateInput,
} from '@/types/templates/templates.types'

const templatesPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/issue-templates`

const templatePath = (projectId: string, templateId: string): string =>
  `${templatesPath(projectId)}/${encodeURIComponent(templateId)}`

/** Modèles du projet, dans l'ordre. */
export const fetchTemplates = async (projectId: string): Promise<IssueTemplate[]> =>
  parseTemplates(await apiClient.get<unknown>(templatesPath(projectId)))

export const createTemplate = async (
  projectId: string,
  input: TemplateInput,
): Promise<IssueTemplate> =>
  parseTemplate(await apiClient.post<unknown>(templatesPath(projectId), input))

export const updateTemplate = async (
  projectId: string,
  { id, change }: UpdateTemplateInput,
): Promise<IssueTemplate> =>
  parseTemplate(await apiClient.patch<unknown>(templatePath(projectId, id), change))

export const setTemplateDefault = async (
  projectId: string,
  { id, isDefault }: TemplateDefaultInput,
): Promise<IssueTemplate> =>
  parseTemplate(
    await apiClient.put<unknown>(`${templatePath(projectId, id)}/default`, { isDefault }),
  )

/** Nouvel ordre : tous les identifiants, une fois chacun. */
export const orderTemplates = async (projectId: string, ids: string[]): Promise<IssueTemplate[]> =>
  parseTemplates(await apiClient.put<unknown>(`${templatesPath(projectId)}/order`, { ids }))

export const deleteTemplate = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(templatePath(projectId, id))
}
