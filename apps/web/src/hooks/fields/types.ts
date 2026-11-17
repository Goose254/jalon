// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  AddOptionInput,
  CustomField,
  NewFieldInput,
  OptionTarget,
  OrderOptionsInput,
  RenameOptionInput,
  UpdateFieldInput,
} from '@/types/fields/fields.types'

/** Mutations disponibles sur les définitions de champs d'un projet */
export type FieldMutations = {
  create: UseMutationResult<CustomField, Error, NewFieldInput>
  update: UseMutationResult<CustomField, Error, UpdateFieldInput>
  order: UseMutationResult<CustomField[], Error, string[]>
  archive: UseMutationResult<CustomField, Error, string>
  restore: UseMutationResult<CustomField, Error, string>
  remove: UseMutationResult<void, Error, string>
}

/** Mutations disponibles sur les options d'un champ à choix */
export type OptionMutations = {
  add: UseMutationResult<CustomField, Error, AddOptionInput>
  rename: UseMutationResult<CustomField, Error, RenameOptionInput>
  order: UseMutationResult<CustomField, Error, OrderOptionsInput>
  archive: UseMutationResult<CustomField, Error, OptionTarget>
  restore: UseMutationResult<CustomField, Error, OptionTarget>
  remove: UseMutationResult<void, Error, OptionTarget>
}
