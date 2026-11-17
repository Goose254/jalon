// -- Imports bibliothèques --
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { fetchBacklog } from '@/services/planning/backlog.service'
import { fetchBoard, fetchTargetStatusIds } from '@/services/planning/board.service'
import { PLANNING_KEYS } from '@/services/planning/planningKeys'
import { fetchSprintReport, fetchSprints } from '@/services/planning/sprints.service'
import type { Backlog, BacklogDepth } from '@/types/planning/backlog.types'
import type { Board, BoardFilters } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import type { SprintList, SprintReport } from '@/types/planning/sprints.types'

/** Durée pendant laquelle les statuts atteignables depuis un ticket restent frais, en millisecondes. */
const TARGETS_STALE_MS: number = 30_000

/** Le tableau du projet ; le précédent reste affiché pendant qu'un filtre se recharge. */
export const useBoardQuery = (
  projectId: string,
  filters: BoardFilters,
): UseQueryResult<Board, Error> =>
  useQuery<Board, Error>({
    queryKey: PLANNING_KEYS.board(projectId, filters),
    queryFn: (): Promise<Board> => fetchBoard(projectId, filters),
    placeholderData: keepPreviousData,
    retry: false,
  })

/** Le backlog du projet, avec les pages supplémentaires déjà demandées par groupe. */
export const useBacklogQuery = (
  projectId: string,
  depth: BacklogDepth,
): UseQueryResult<Backlog, Error> =>
  useQuery<Backlog, Error>({
    queryKey: PLANNING_KEYS.backlog(projectId, depth),
    queryFn: (): Promise<Backlog> => fetchBacklog(projectId, depth),
    placeholderData: keepPreviousData,
    retry: false,
  })

/** Les sprints du projet et l'état de l'option. */
export const useSprintsQuery = (projectId: string): UseQueryResult<SprintList, Error> =>
  useQuery<SprintList, Error>({
    queryKey: PLANNING_KEYS.sprints(projectId),
    queryFn: (): Promise<SprintList> => fetchSprints(projectId),
    retry: false,
  })

/** Le rapport d'un sprint clos ; la lecture n'a lieu que si `sprintId` est donné. */
export const useSprintReportQuery = (
  projectId: string,
  sprintId: string | null,
): UseQueryResult<SprintReport, Error> =>
  useQuery<SprintReport, Error>({
    queryKey: PLANNING_KEYS.report(projectId, sprintId ?? ''),
    queryFn: (): Promise<SprintReport> => fetchSprintReport(projectId, sprintId ?? ''),
    enabled: sprintId !== null,
    retry: false,
  })

/**
 * Lecture, au début d'un glisser, des statuts que la personne peut atteindre depuis un ticket ; la réponse est
 * gardée un court moment pour que reprendre la même carte ne rappelle pas le serveur.
 */
export const useTargetStatuses = (
  projectId: string,
): ((issue: PlanningIssue) => Promise<string[]>) => {
  const client = useQueryClient()

  return (issue: PlanningIssue): Promise<string[]> =>
    client.query<string[], Error>({
      queryKey: PLANNING_KEYS.transitions(projectId, issue.id, issue.version),
      queryFn: (): Promise<string[]> => fetchTargetStatusIds(projectId, issue.number),
      staleTime: TARGETS_STALE_MS,
    })
}

/** Statuts atteignables depuis un ticket, pour le menu « Déplacer » ; la lecture n'a lieu que si `issue` est donné. */
export const useTargetStatusesQuery = (
  projectId: string,
  issue: PlanningIssue | null,
): UseQueryResult<string[], Error> =>
  useQuery<string[], Error>({
    queryKey: PLANNING_KEYS.transitions(projectId, issue?.id ?? '', issue?.version ?? 0),
    queryFn: (): Promise<string[]> => fetchTargetStatusIds(projectId, issue?.number ?? 0),
    enabled: issue !== null,
    staleTime: TARGETS_STALE_MS,
    retry: false,
  })
