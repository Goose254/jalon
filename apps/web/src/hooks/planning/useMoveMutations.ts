// -- Imports bibliothèques --
import { useMutation, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query'

// -- Imports internes --
import { invalidatePlanning } from '@/hooks/planning/invalidate'
import type {
  BoardMoveVariables,
  MoveHandlers,
  MoveMutations,
  PlanVariables,
  RankVariables,
} from '@/hooks/planning/types'
import { moveCard } from '@/services/planning/board.service'
import { PLANNING_KEYS } from '@/services/planning/planningKeys'
import { rankIssue } from '@/services/planning/rank.service'
import { addSprintIssues, removeSprintIssues } from '@/services/planning/sprints.service'
import type { Backlog } from '@/types/planning/backlog.types'
import type { Board } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import {
  moveCardInBoard,
  moveRowInBacklog,
  replaceCard,
  replaceRow,
} from '@/utils/planningCache.utils'

type Snapshots<Data> = [QueryKey, Data | undefined][]

/** Copie des lectures en cache d'une famille de clés, pour les remettre telles quelles après un refus. */
const snapshotOf = async <Data>(
  client: QueryClient,
  key: readonly unknown[],
): Promise<Snapshots<Data>> => {
  await client.cancelQueries({ queryKey: key })

  return client.getQueriesData<Data>({ queryKey: key })
}

const restore = <Data>(client: QueryClient, snapshots: Snapshots<Data> | undefined): void => {
  snapshots?.forEach(([key, data]: [QueryKey, Data | undefined]): void => {
    client.setQueryData(key, data)
  })
}

/**
 * Déplacer une carte, classer un ticket et le placer dans un sprint. Chaque geste met l'écran à jour tout de
 * suite ; un refus remet la copie d'avant, et le serveur est relu dans tous les cas.
 */
export const useMoveMutations = (projectId: string, handlers: MoveHandlers = {}): MoveMutations => {
  const client: QueryClient = useQueryClient()
  const boardKey: readonly unknown[] = PLANNING_KEYS.boardAll(projectId)
  const backlogKey: readonly unknown[] = PLANNING_KEYS.backlogAll(projectId)
  const settle = (): Promise<void> => invalidatePlanning(client, projectId)

  const board = useMutation<PlanningIssue, Error, BoardMoveVariables, Snapshots<Board>>({
    mutationFn: ({
      issue,
      statusId,
      placement,
      confirmSubtasks,
    }: BoardMoveVariables): Promise<PlanningIssue> =>
      moveCard(projectId, {
        issueId: issue.id,
        version: issue.version,
        statusId,
        placement,
        confirmSubtasks,
      }),
    onMutate: async ({ issue, statusId, index }: BoardMoveVariables): Promise<Snapshots<Board>> => {
      const snapshots: Snapshots<Board> = await snapshotOf<Board>(client, boardKey)
      client.setQueriesData<Board>(
        { queryKey: boardKey },
        (data: Board | undefined): Board | undefined =>
          data === undefined ? data : moveCardInBoard(data, issue.id, statusId, index),
      )

      return snapshots
    },
    onSuccess: (issue: PlanningIssue): void => {
      client.setQueriesData<Board>(
        { queryKey: boardKey },
        (data: Board | undefined): Board | undefined =>
          data === undefined ? data : replaceCard(data, issue),
      )
    },
    onError: (
      error: Error,
      variables: BoardMoveVariables,
      snapshots: Snapshots<Board> | undefined,
    ): void => {
      restore(client, snapshots)
      handlers.onBoardError?.(error, variables)
    },
    onSettled: settle,
  })

  const rank = useMutation<PlanningIssue, Error, RankVariables, Snapshots<Backlog>>({
    mutationFn: ({ issue, placement }: RankVariables): Promise<PlanningIssue> =>
      rankIssue(projectId, { issueId: issue.id, version: issue.version, placement }),
    onMutate: async ({ issue, groupId, index }: RankVariables): Promise<Snapshots<Backlog>> => {
      const snapshots: Snapshots<Backlog> = await snapshotOf<Backlog>(client, backlogKey)
      client.setQueriesData<Backlog>(
        { queryKey: backlogKey },
        (data: Backlog | undefined): Backlog | undefined =>
          data === undefined ? data : moveRowInBacklog(data, issue.id, groupId, index),
      )

      return snapshots
    },
    onSuccess: (issue: PlanningIssue): void => {
      client.setQueriesData<Backlog>(
        { queryKey: backlogKey },
        (data: Backlog | undefined): Backlog | undefined =>
          data === undefined ? data : replaceRow(data, issue),
      )
    },
    onError: (
      error: Error,
      variables: RankVariables,
      snapshots: Snapshots<Backlog> | undefined,
    ): void => {
      restore(client, snapshots)
      handlers.onRankError?.(error, variables)
    },
    onSettled: settle,
  })

  const plan = useMutation<unknown, Error, PlanVariables, Snapshots<Backlog>>({
    mutationFn: async ({
      issue,
      fromGroupId,
      toGroupId,
      placement,
    }: PlanVariables): Promise<unknown> => {
      if (toGroupId === null && fromGroupId !== null) {
        await removeSprintIssues(projectId, fromGroupId, [issue.id])
      } else if (toGroupId !== null) {
        await addSprintIssues(projectId, toGroupId, [issue.id])
      }
      if (placement === null) {
        return null
      }

      // Entrer dans un sprint ou en sortir fait monter la version d'écriture du ticket d'un cran.
      return rankIssue(projectId, { issueId: issue.id, version: issue.version + 1, placement })
    },
    onMutate: async ({ issue, toGroupId, index }: PlanVariables): Promise<Snapshots<Backlog>> => {
      const snapshots: Snapshots<Backlog> = await snapshotOf<Backlog>(client, backlogKey)
      client.setQueriesData<Backlog>(
        { queryKey: backlogKey },
        (data: Backlog | undefined): Backlog | undefined =>
          data === undefined ? data : moveRowInBacklog(data, issue.id, toGroupId, index),
      )

      return snapshots
    },
    onError: (
      error: Error,
      variables: PlanVariables,
      snapshots: Snapshots<Backlog> | undefined,
    ): void => {
      restore(client, snapshots)
      handlers.onPlanError?.(error, variables)
    },
    onSettled: settle,
  })

  return { board, rank, plan }
}
