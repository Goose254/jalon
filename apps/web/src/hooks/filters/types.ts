// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreateFilterInput,
  SavedFilter,
  UpdateFilterInput,
} from '@/types/filters/filters.types'

/** Variables de la modification d'un filtre */
export type UpdateFilterVariables = {
  id: string
  change: UpdateFilterInput
}

/** Mutations sur les filtres enregistrés */
export type SavedFilterMutations = {
  create: UseMutationResult<SavedFilter, Error, CreateFilterInput>
  update: UseMutationResult<SavedFilter, Error, UpdateFilterVariables>
  remove: UseMutationResult<void, Error, string>
}
