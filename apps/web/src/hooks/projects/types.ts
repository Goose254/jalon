// -- Imports bibliothèques --
import type { ProjectMailSettingsInput, ProjectMailView } from '@jalon/shared'
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  AddMemberInput,
  ChangeRoleInput,
  CreateProjectInput,
  Project,
  ProjectMember,
  UpdateProjectInput,
} from '@/types/projects/projects.types'

/** Mutations disponibles sur un projet */
export type ProjectMutations = {
  update: UseMutationResult<Project, Error, UpdateProjectInput>
  archive: UseMutationResult<Project, Error, void>
  restore: UseMutationResult<Project, Error, void>
}

/** Création d'un projet */
export type CreateProjectMutation = UseMutationResult<Project, Error, CreateProjectInput>

/** Mutations disponibles sur les membres d'un projet */
export type MemberMutations = {
  add: UseMutationResult<ProjectMember, Error, AddMemberInput>
  change: UseMutationResult<ProjectMember, Error, ChangeRoleInput>
  remove: UseMutationResult<void, Error, string>
}

/** Écriture du courriel entrant d'un projet et régénération de son adresse */
export type ProjectMailMutations = {
  save: UseMutationResult<ProjectMailView, Error, ProjectMailSettingsInput>
  regenerate: UseMutationResult<ProjectMailView, Error, void>
}
