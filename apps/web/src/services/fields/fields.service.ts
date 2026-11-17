// -- Imports internes --
import { parseField, parseFields } from '@/schemas/fields/fields.schemas'
import { apiClient } from '@/services/api/client'
import type {
  AddOptionInput,
  CustomField,
  NewFieldInput,
  OptionTarget,
  OrderOptionsInput,
  RenameOptionInput,
  UpdateFieldInput,
} from '@/types/fields/fields.types'

const fieldsPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/fields`

const fieldPath = (projectId: string, fieldId: string): string =>
  `${fieldsPath(projectId)}/${encodeURIComponent(fieldId)}`

const optionPath = (projectId: string, { fieldId, optionId }: OptionTarget): string =>
  `${fieldPath(projectId, fieldId)}/options/${encodeURIComponent(optionId)}`

/** Champs du projet, archivés compris. */
export const fetchFields = async (projectId: string): Promise<CustomField[]> =>
  parseFields(await apiClient.get<unknown>(fieldsPath(projectId)))

export const createField = async (projectId: string, input: NewFieldInput): Promise<CustomField> =>
  parseField(await apiClient.post<unknown>(fieldsPath(projectId), input))

export const updateField = async (
  projectId: string,
  { id, change }: UpdateFieldInput,
): Promise<CustomField> =>
  parseField(await apiClient.patch<unknown>(fieldPath(projectId, id), change))

/** Nouvel ordre : tous les identifiants, une fois chacun. */
export const orderFields = async (projectId: string, ids: string[]): Promise<CustomField[]> =>
  parseFields(await apiClient.put<unknown>(`${fieldsPath(projectId)}/order`, { ids }))

export const archiveField = async (projectId: string, id: string): Promise<CustomField> =>
  parseField(await apiClient.post<unknown>(`${fieldPath(projectId, id)}/archive`))

export const restoreField = async (projectId: string, id: string): Promise<CustomField> =>
  parseField(await apiClient.post<unknown>(`${fieldPath(projectId, id)}/restore`))

export const deleteField = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(fieldPath(projectId, id))
}

/** Les actions sur les options répondent par le champ à jour. */
export const addOption = async (
  projectId: string,
  { fieldId, label }: AddOptionInput,
): Promise<CustomField> =>
  parseField(await apiClient.post<unknown>(`${fieldPath(projectId, fieldId)}/options`, { label }))

export const renameOption = async (
  projectId: string,
  { label, ...target }: RenameOptionInput,
): Promise<CustomField> =>
  parseField(await apiClient.patch<unknown>(optionPath(projectId, target), { label }))

export const orderOptions = async (
  projectId: string,
  { fieldId, ids }: OrderOptionsInput,
): Promise<CustomField> =>
  parseField(
    await apiClient.put<unknown>(`${fieldPath(projectId, fieldId)}/options/order`, { ids }),
  )

export const archiveOption = async (
  projectId: string,
  target: OptionTarget,
): Promise<CustomField> =>
  parseField(await apiClient.post<unknown>(`${optionPath(projectId, target)}/archive`))

export const restoreOption = async (
  projectId: string,
  target: OptionTarget,
): Promise<CustomField> =>
  parseField(await apiClient.post<unknown>(`${optionPath(projectId, target)}/restore`))

export const deleteOption = async (projectId: string, target: OptionTarget): Promise<void> => {
  await apiClient.delete<void>(optionPath(projectId, target))
}
