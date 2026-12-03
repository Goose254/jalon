// -- Imports internes --
import {
  parseHistoryPage,
  parseIssue,
  parseIssuePage,
  parseTransitions,
} from '@/schemas/issues/issues.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreateIssueInput,
  HistoryPage,
  Issue,
  IssueFilters,
  IssuePage,
  IssuePatch,
  Transition,
} from '@/types/issues/issues.types'
import { requestParams } from '@/utils/issueFilters.utils'

/** Nombre de tickets demandés par page de la liste. */
export const ISSUE_PAGE_SIZE: number = 50

const issuesPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/issues`

const issuePath = (projectId: string, number: number): string =>
  `${issuesPath(projectId)}/${number}`

/** Une page de tickets d'un projet, dans l'ordre des filtres, après le curseur donné. */
export const fetchIssues = async (
  projectId: string,
  filters: IssueFilters,
  cursor: string | null,
): Promise<IssuePage> =>
  parseIssuePage(
    await apiClient.get<unknown>(issuesPath(projectId), {
      params: { ...requestParams(filters), cursor, limit: ISSUE_PAGE_SIZE },
    }),
  )

/** Une page de tickets de tous les projets que la personne lit, après le curseur donné. */
export const fetchCrossIssues = async (
  filters: IssueFilters,
  cursor: string | null,
): Promise<IssuePage> =>
  parseIssuePage(
    await apiClient.get<unknown>('/issues', {
      params: { ...requestParams(filters), cursor, limit: ISSUE_PAGE_SIZE },
    }),
  )

export const fetchIssue = async (projectId: string, number: number): Promise<Issue> =>
  parseIssue(await apiClient.get<unknown>(issuePath(projectId, number)))

/** Résout une clé (`ABC-12`) en ticket ; un 404 vaut pour inconnu comme pour illisible. */
export const fetchIssueByKey = async (key: string): Promise<Issue> =>
  parseIssue(await apiClient.get<unknown>(`/issues/${encodeURIComponent(key)}`))

export const createIssue = async (projectId: string, input: CreateIssueInput): Promise<Issue> =>
  parseIssue(await apiClient.post<unknown>(issuesPath(projectId), input))

/** Modifie des champs d'un ticket à partir de la version lue. */
export const updateIssue = async (
  projectId: string,
  number: number,
  patch: IssuePatch,
  version: number,
): Promise<Issue> =>
  parseIssue(await apiClient.patch<unknown>(issuePath(projectId, number), { ...patch, version }))

export const deleteIssue = async (projectId: string, number: number): Promise<void> => {
  await apiClient.delete<void>(issuePath(projectId, number))
}

export const fetchTransitions = async (projectId: string, number: number): Promise<Transition[]> =>
  parseTransitions(await apiClient.get<unknown>(`${issuePath(projectId, number)}/transitions`))

export const applyTransition = async (
  projectId: string,
  number: number,
  transitionId: string,
  version: number,
  confirmSubtasks?: boolean,
): Promise<Issue> =>
  parseIssue(
    await apiClient.post<unknown>(`${issuePath(projectId, number)}/transitions`, {
      transitionId,
      version,
      ...(confirmSubtasks === true ? { confirmSubtasks } : {}),
    }),
  )

export const fetchHistory = async (
  projectId: string,
  number: number,
  cursor: string | null,
): Promise<HistoryPage> =>
  parseHistoryPage(
    await apiClient.get<unknown>(`${issuePath(projectId, number)}/history`, {
      params: { cursor, limit: 100 },
    }),
  )
