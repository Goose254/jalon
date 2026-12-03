// -- Imports bibliothèques --
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreateIssueMutation,
  IssueMutations,
  TransitionVariables,
  UpdateIssueVariables,
} from '@/hooks/issues/types'
import { parseStaleCurrent } from '@/schemas/issues/issues.schemas'
import { ApiClientError } from '@/services/api/client'
import { reasonOf } from '@/services/api/error.utils'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import {
  applyTransition,
  createIssue,
  deleteIssue,
  updateIssue,
} from '@/services/issues/issues.service'
import { unwatchIssue, watchIssue } from '@/services/issues/related.service'
import { RELEASE_KEYS } from '@/services/releases/releaseKeys'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import type { CreateIssueInput, Issue } from '@/types/issues/issues.types'

/**
 * Sur un refus `stale`, le ticket courant que le serveur joint remplace la copie en cache : l'écran
 * repart de la version à jour sans attendre une relecture.
 */
const refreshFromStale = (client: QueryClient, projectId: string, error: Error): void => {
  if (reasonOf(error) !== 'stale' || !(error instanceof ApiClientError)) {
    return
  }
  const current: Issue | null = parseStaleCurrent(error.payload)
  if (current !== null) {
    client.setQueryData(ISSUE_KEYS.detail(projectId, current.number), current)
  }
}

/** Recharge ce que le projet affiche, les listes sur tous les projets et les totaux des versions et des epics, qui comptent les mêmes tickets. */
const invalidateLists = async (client: QueryClient, projectId: string): Promise<void> => {
  await Promise.all([
    client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) }),
    client.invalidateQueries({ queryKey: ISSUE_KEYS.cross }),
    client.invalidateQueries({ queryKey: RELEASE_KEYS.all(projectId) }),
  ])
}

/** Création d'un ticket : le cache du projet est invalidé quand le serveur a répondu. */
export const useCreateIssue = (projectId: string): CreateIssueMutation => {
  const client: QueryClient = useQueryClient()

  return useMutation<Issue, Error, CreateIssueInput>({
    mutationFn: (input: CreateIssueInput): Promise<Issue> => createIssue(projectId, input),
    onSettled: (): Promise<void> => invalidateLists(client, projectId),
  })
}

/**
 * Modification, mouvement, suppression et observation d'un ticket. Aucune mise à jour optimiste, sauf
 * l'observation ; le cache du projet est invalidé quand le serveur a répondu, réussite ou refus.
 */
export const useIssueMutations = (projectId: string, number: number): IssueMutations => {
  const client: QueryClient = useQueryClient()
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? '')
  const settle = (): Promise<void> => invalidateLists(client, projectId)

  const update: UseMutationResult<Issue, Error, UpdateIssueVariables> = useMutation({
    mutationFn: ({ patch, version }: UpdateIssueVariables): Promise<Issue> =>
      updateIssue(projectId, number, patch, version),
    onError: (error: Error): void => refreshFromStale(client, projectId, error),
    onSettled: settle,
  })
  const transition: UseMutationResult<Issue, Error, TransitionVariables> = useMutation({
    mutationFn: ({ transitionId, version, confirmSubtasks }: TransitionVariables): Promise<Issue> =>
      applyTransition(projectId, number, transitionId, version, confirmSubtasks),
    onError: (error: Error): void => refreshFromStale(client, projectId, error),
    onSettled: settle,
  })
  const remove: UseMutationResult<void, Error, void> = useMutation({
    mutationFn: (): Promise<void> => deleteIssue(projectId, number),
    // Le ticket supprimé ne se relit plus : sa relecture rendrait un 404 et démonterait l'écran avant la navigation.
    onSuccess: (): void => client.removeQueries({ queryKey: ISSUE_KEYS.detail(projectId, number) }),
    onSettled: settle,
  })
  const watch: UseMutationResult<void, Error, boolean> = useMutation({
    mutationFn: (watching: boolean): Promise<void> =>
      watching ? watchIssue(projectId, number) : unwatchIssue(projectId, number, userId),
    onMutate: async (watching: boolean): Promise<{ previous: Issue | undefined }> => {
      const key: readonly unknown[] = ISSUE_KEYS.detail(projectId, number)
      await client.cancelQueries({ queryKey: key })
      const previous: Issue | undefined = client.getQueryData<Issue>(key)
      if (previous !== undefined) {
        client.setQueryData<Issue>(key, {
          ...previous,
          watching,
          watcherCount: Math.max(0, previous.watcherCount + (watching ? 1 : -1)),
        })
      }

      return { previous }
    },
    onError: (
      _error: Error,
      _watching: boolean,
      context: { previous: Issue | undefined } | undefined,
    ): void => {
      if (context?.previous !== undefined) {
        client.setQueryData(ISSUE_KEYS.detail(projectId, number), context.previous)
      }
    },
    onSettled: settle,
  })

  return { update, transition, remove, watch }
}
