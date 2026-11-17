// -- Imports internes --
import type { FieldMutations, OptionMutations } from '@/hooks/fields/types'
import { useFieldMutation } from '@/hooks/fields/useFieldMutation'
import {
  addOption,
  archiveField,
  archiveOption,
  createField,
  deleteField,
  deleteOption,
  orderFields,
  orderOptions,
  renameOption,
  restoreField,
  restoreOption,
  updateField,
} from '@/services/fields/fields.service'
import type {
  AddOptionInput,
  CustomField,
  NewFieldInput,
  OptionTarget,
  OrderOptionsInput,
  RenameOptionInput,
  UpdateFieldInput,
} from '@/types/fields/fields.types'

/** Création, réglages, ordre, archivage et suppression des champs. */
export const useFieldMutations = (projectId: string): FieldMutations => ({
  create: useFieldMutation(projectId, (input: NewFieldInput): Promise<CustomField> =>
    createField(projectId, input),
  ),
  update: useFieldMutation(projectId, (input: UpdateFieldInput): Promise<CustomField> =>
    updateField(projectId, input),
  ),
  order: useFieldMutation(projectId, (ids: string[]): Promise<CustomField[]> =>
    orderFields(projectId, ids),
  ),
  archive: useFieldMutation(projectId, (id: string): Promise<CustomField> =>
    archiveField(projectId, id),
  ),
  restore: useFieldMutation(projectId, (id: string): Promise<CustomField> =>
    restoreField(projectId, id),
  ),
  remove: useFieldMutation(projectId, (id: string): Promise<void> => deleteField(projectId, id)),
})

/** Ajout, renommage, ordre, archivage et suppression des options d'un champ à choix. */
export const useOptionMutations = (projectId: string): OptionMutations => ({
  add: useFieldMutation(projectId, (input: AddOptionInput): Promise<CustomField> =>
    addOption(projectId, input),
  ),
  rename: useFieldMutation(projectId, (input: RenameOptionInput): Promise<CustomField> =>
    renameOption(projectId, input),
  ),
  order: useFieldMutation(projectId, (input: OrderOptionsInput): Promise<CustomField> =>
    orderOptions(projectId, input),
  ),
  archive: useFieldMutation(projectId, (target: OptionTarget): Promise<CustomField> =>
    archiveOption(projectId, target),
  ),
  restore: useFieldMutation(projectId, (target: OptionTarget): Promise<CustomField> =>
    restoreOption(projectId, target),
  ),
  remove: useFieldMutation(projectId, (target: OptionTarget): Promise<void> =>
    deleteOption(projectId, target),
  ),
})
