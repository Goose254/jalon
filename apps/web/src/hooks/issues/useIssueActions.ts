// -- Imports bibliothèques --
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import {
  archiveDone,
  archiveIssue,
  cloneIssue,
  moveIssue,
  previewMove,
  restoreIssue,
  runBulkChunked,
} from '@/services/issues/actions.service'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { PLANNING_KEYS } from '@/services/planning/planningKeys'
import { RELEASE_KEYS } from '@/services/releases/releaseKeys'
import type {
  ArchiveDoneInput,
  BulkInput,
  BulkResult,
  CloneInput,
  CloneResult,
  MoveChoice,
  MoveInput,
  MovePlan,
  MoveResult,
} from '@/types/issues/actions.types'
import type { Issue } from '@/types/issues/issues.types'

/** Recharge ce que le projet affiche : les listes, le tableau, le backlog et les totaux des versions et des epics. */
const refresh = async (client: QueryClient, projectId: string): Promise<void> => {
  await Promise.all([
    client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) }),
    client.invalidateQueries({ queryKey: ISSUE_KEYS.cross }),
    client.invalidateQueries({ queryKey: PLANNING_KEYS.boardAll(projectId) }),
    client.invalidateQueries({ queryKey: PLANNING_KEYS.backlogAll(projectId) }),
    client.invalidateQueries({ queryKey: RELEASE_KEYS.all(projectId) }),
  ])
}

/** Copie d'un ticket. */
export const useCloneIssue = (
  projectId: string,
  number: number,
): UseMutationResult<CloneResult, Error, CloneInput> => {
  const client: QueryClient = useQueryClient()

  return useMutation<CloneResult, Error, CloneInput>({
    mutationFn: (input: CloneInput): Promise<CloneResult> => cloneIssue(projectId, number, input),
    onSettled: (): Promise<void> => refresh(client, projectId),
  })
}

/** Aperçu de la correspondance d'un déplacement ; il se relit à chaque choix de la personne. */
export const useMovePreview = (
  projectId: string,
  number: number,
  choice: MoveChoice | null,
): UseQueryResult<MovePlan, Error> =>
  useQuery<MovePlan, Error>({
    // Hors de la famille `issues/<projet>` : un déplacement qui réussit ne relit pas l'aperçu d'un ticket qui n'y est plus.
    queryKey: ['issue-move-preview', projectId, number, choice],
    queryFn: (): Promise<MovePlan> => previewMove(projectId, number, choice as MoveChoice),
    enabled: choice !== null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    placeholderData: keepPreviousData,
  })

/** Déplacement d'un ticket : le projet d'origine et celui de destination sont rechargés. */
export const useMoveIssue = (
  projectId: string,
  number: number,
): UseMutationResult<MoveResult, Error, MoveInput> => {
  const client: QueryClient = useQueryClient()

  return useMutation<MoveResult, Error, MoveInput>({
    mutationFn: (input: MoveInput): Promise<MoveResult> => moveIssue(projectId, number, input),
    onSuccess: (result: MoveResult): Promise<void> => refresh(client, result.issue.projectId),
    onSettled: (): Promise<void> => refresh(client, projectId),
  })
}

/** Archivage et restauration d'un ticket, à partir de sa version lue. */
export const useArchiveIssue = (
  projectId: string,
  number: number,
): {
  archive: UseMutationResult<Issue, Error, number>
  restore: UseMutationResult<Issue, Error, number>
} => {
  const client: QueryClient = useQueryClient()
  const settle = (): Promise<void> => refresh(client, projectId)
  const archive = useMutation<Issue, Error, number>({
    mutationFn: (version: number): Promise<Issue> => archiveIssue(projectId, number, version),
    onSettled: settle,
  })
  const restore = useMutation<Issue, Error, number>({
    mutationFn: (version: number): Promise<Issue> => restoreIssue(projectId, number, version),
    onSettled: settle,
  })

  return { archive, restore }
}

/** Archivage des tickets terminés depuis longtemps : le tableau et les listes sont rechargés. */
export const useArchiveDone = (
  projectId: string,
): UseMutationResult<{ archived: number }, Error, ArchiveDoneInput> => {
  const client: QueryClient = useQueryClient()

  return useMutation<{ archived: number }, Error, ArchiveDoneInput>({
    mutationFn: (input: ArchiveDoneInput): Promise<{ archived: number }> =>
      archiveDone(projectId, input),
    onSettled: (): Promise<void> => refresh(client, projectId),
  })
}

/** Action en lot : la réponse dit, ticket par ticket, ce qui est fait, ignoré ou en échec. */
export const useBulkAction = (
  projectId: string,
): UseMutationResult<BulkResult, Error, BulkInput> => {
  const client: QueryClient = useQueryClient()

  return useMutation<BulkResult, Error, BulkInput>({
    mutationFn: (input: BulkInput): Promise<BulkResult> => runBulkChunked(projectId, input),
    onSettled: (
      _result: BulkResult | undefined,
      _error: Error | null,
      input: BulkInput,
    ): Promise<void> => (input.dryRun === true ? Promise.resolve() : refresh(client, projectId)),
  })
}
