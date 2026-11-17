// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  DeleteStatusInput,
  IssueStatus,
  IssueType,
  NewStatusInput,
  NewTransitionInput,
  NewTypeInput,
  Transition,
  UpdateStatusInput,
  UpdateTransitionInput,
  UpdateTypeInput,
} from '@/types/workflow/workflow.types'

/** Mutations disponibles sur les statuts d'un projet */
export type StatusMutations = {
  create: UseMutationResult<IssueStatus, Error, NewStatusInput>
  update: UseMutationResult<IssueStatus, Error, UpdateStatusInput>
  remove: UseMutationResult<void, Error, DeleteStatusInput>
}

/** Mutations disponibles sur les transitions d'un projet */
export type TransitionMutations = {
  create: UseMutationResult<Transition, Error, NewTransitionInput>
  update: UseMutationResult<Transition, Error, UpdateTransitionInput>
  remove: UseMutationResult<void, Error, string>
}

/** Mutations disponibles sur les types de ticket d'un projet */
export type TypeMutations = {
  create: UseMutationResult<IssueType, Error, NewTypeInput>
  update: UseMutationResult<IssueType, Error, UpdateTypeInput>
  remove: UseMutationResult<void, Error, string>
}
