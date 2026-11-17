// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreateVersionInput,
  ReleaseVersionVariables,
  UpdateVersionVariables,
  Version,
} from '@/types/releases/releases.types'

/** Mutations sur les versions d'un projet */
export type VersionMutations = {
  create: UseMutationResult<Version, Error, CreateVersionInput>
  update: UseMutationResult<Version, Error, UpdateVersionVariables>
  release: UseMutationResult<Version, Error, ReleaseVersionVariables>
  archive: UseMutationResult<Version, Error, string>
  remove: UseMutationResult<void, Error, string>
}
