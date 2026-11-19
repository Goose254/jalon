// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreatedBranch,
  CreatedMergeRequest,
  GitlabAutomation,
  GitlabConnection,
  GitlabLink,
  NewAutomationInput,
  NewBranchInput,
  NewConnectionInput,
  NewLinkInput,
  NewMergeRequestInput,
  ReconcileResult,
  UnlinkResult,
  UpdateAutomationInput,
  UpdateConnectionInput,
  UpdateLinkInput,
} from '@/types/gitlab/gitlab.types'

/** Mutations disponibles sur les connexions de l'instance */
export type ConnectionMutations = {
  create: UseMutationResult<GitlabConnection, Error, NewConnectionInput>
  update: UseMutationResult<GitlabConnection, Error, UpdateConnectionInput>
  remove: UseMutationResult<void, Error, string>
}

/** Mutations disponibles sur les dépôts liés à un projet */
export type LinkMutations = {
  create: UseMutationResult<GitlabLink, Error, NewLinkInput>
  update: UseMutationResult<GitlabLink, Error, UpdateLinkInput>
  remove: UseMutationResult<UnlinkResult, Error, string>
  register: UseMutationResult<GitlabLink, Error, string>
  reconcile: UseMutationResult<ReconcileResult, Error, string>
}

/** Mutations disponibles sur les règles d'automatisation d'un projet */
export type AutomationMutations = {
  create: UseMutationResult<GitlabAutomation, Error, NewAutomationInput>
  update: UseMutationResult<GitlabAutomation, Error, UpdateAutomationInput>
  remove: UseMutationResult<void, Error, string>
}

/** Actions d'un ticket sur GitLab */
export type DevelopmentMutations = {
  createBranch: UseMutationResult<CreatedBranch, Error, NewBranchInput>
  createMergeRequest: UseMutationResult<CreatedMergeRequest, Error, NewMergeRequestInput>
}
