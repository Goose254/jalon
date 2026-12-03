// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { StatusMutations, TransitionMutations, TypeMutations } from '@/hooks/workflow/types'
import { useWorkflowMutation } from '@/hooks/workflow/useWorkflowMutation'
import {
  createStatus,
  createTransition,
  createType,
  deleteStatus,
  deleteTransition,
  deleteType,
  setAutoArchive,
  setWipBlocking,
  updateStatus,
  updateTransition,
  updateType,
} from '@/services/workflow/workflow.service'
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

/** Création, réglage, ordre et suppression des statuts. */
export const useStatusMutations = (projectId: string): StatusMutations => ({
  create: useWorkflowMutation(projectId, (input: NewStatusInput): Promise<IssueStatus> =>
    createStatus(projectId, input),
  ),
  update: useWorkflowMutation(projectId, (input: UpdateStatusInput): Promise<IssueStatus> =>
    updateStatus(projectId, input),
  ),
  remove: useWorkflowMutation(projectId, (input: DeleteStatusInput): Promise<void> =>
    deleteStatus(projectId, input),
  ),
})

/** Création, modification et suppression des transitions. */
export const useTransitionMutations = (projectId: string): TransitionMutations => ({
  create: useWorkflowMutation(projectId, (input: NewTransitionInput): Promise<Transition> =>
    createTransition(projectId, input),
  ),
  update: useWorkflowMutation(projectId, (input: UpdateTransitionInput): Promise<Transition> =>
    updateTransition(projectId, input),
  ),
  remove: useWorkflowMutation(projectId, (id: string): Promise<void> =>
    deleteTransition(projectId, id),
  ),
})

/** Création, modification et suppression des types de ticket. */
export const useTypeMutations = (projectId: string): TypeMutations => ({
  create: useWorkflowMutation(projectId, (input: NewTypeInput): Promise<IssueType> =>
    createType(projectId, input),
  ),
  update: useWorkflowMutation(projectId, (input: UpdateTypeInput): Promise<IssueType> =>
    updateType(projectId, input),
  ),
  remove: useWorkflowMutation(projectId, (id: string): Promise<void> => deleteType(projectId, id)),
})

/** Règle des limites d'en-cours du projet : bloquantes ou seulement signalées. */
export const useWipBlockingMutation = (
  projectId: string,
): UseMutationResult<void, Error, boolean> =>
  useWorkflowMutation(projectId, (blocking: boolean): Promise<void> =>
    setWipBlocking(projectId, blocking),
  )

/** Durée d'archivage automatique des tickets terminés du projet. */
export const useAutoArchiveMutation = (
  projectId: string,
): UseMutationResult<void, Error, number | null> =>
  useWorkflowMutation(projectId, (days: number | null): Promise<void> =>
    setAutoArchive(projectId, days),
  )
