// -- Imports bibliothèques --
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import {
  fetchCrossIssues,
  fetchHistory,
  fetchIssue,
  fetchIssueByKey,
  fetchIssues,
  fetchTransitions,
} from '@/services/issues/issues.service'
import {
  fetchAttachments,
  fetchCitedPages,
  fetchComments,
  fetchLinks,
} from '@/services/issues/related.service'
import type {
  HistoryPage,
  Issue,
  IssueFilters,
  IssuePage,
  Transition,
} from '@/types/issues/issues.types'
import type { Attachment, CommentPage, IssueLink } from '@/types/issues/related.types'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/** Liste des tickets d'un projet par pages à curseur ; la liste précédente reste affichée pendant qu'un filtre se recharge. */
export const useIssuesQuery = (
  projectId: string,
  filters: IssueFilters,
): UseInfiniteQueryResult<InfiniteData<IssuePage, string | null>, Error> =>
  useInfiniteQuery<
    IssuePage,
    Error,
    InfiniteData<IssuePage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: ISSUE_KEYS.list(projectId, filters),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<IssuePage> =>
      fetchIssues(projectId, filters, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: IssuePage): string | null => last.nextCursor,
    placeholderData: keepPreviousData,
  })

/** Liste des tickets de tous les projets lus, par pages à curseur ; la liste précédente reste affichée pendant un rechargement. */
export const useCrossIssuesQuery = (
  filters: IssueFilters,
): UseInfiniteQueryResult<InfiniteData<IssuePage, string | null>, Error> =>
  useInfiniteQuery<
    IssuePage,
    Error,
    InfiniteData<IssuePage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: ISSUE_KEYS.crossList(filters),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<IssuePage> =>
      fetchCrossIssues(filters, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: IssuePage): string | null => last.nextCursor,
    placeholderData: keepPreviousData,
  })

/** Un ticket par son numéro, sans nouvelle tentative sur un refus : un 404 est une réponse. */
export const useIssueQuery = (projectId: string, number: number): UseQueryResult<Issue, Error> =>
  useQuery<Issue, Error>({
    queryKey: ISSUE_KEYS.detail(projectId, number),
    queryFn: (): Promise<Issue> => fetchIssue(projectId, number),
    enabled: number > 0,
    retry: false,
  })

/** Un ticket par sa clé, pour le lien court. */
export const useIssueByKeyQuery = (key: string): UseQueryResult<Issue, Error> =>
  useQuery<Issue, Error>({
    queryKey: ISSUE_KEYS.byKey(key),
    queryFn: (): Promise<Issue> => fetchIssueByKey(key),
    enabled: key !== '',
    retry: false,
  })

/** Mouvements que la personne connectée peut faire sur le ticket maintenant. */
export const useTransitionsQuery = (
  projectId: string,
  number: number,
  version: number,
): UseQueryResult<Transition[], Error> =>
  useQuery<Transition[], Error>({
    queryKey: [...ISSUE_KEYS.transitions(projectId, number), version],
    queryFn: (): Promise<Transition[]> => fetchTransitions(projectId, number),
  })

/** Historique du ticket, du plus ancien au plus récent, par pages. */
export const useHistoryQuery = (
  projectId: string,
  number: number,
): UseInfiniteQueryResult<InfiniteData<HistoryPage, string | null>, Error> =>
  useInfiniteQuery<
    HistoryPage,
    Error,
    InfiniteData<HistoryPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: ISSUE_KEYS.history(projectId, number),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<HistoryPage> =>
      fetchHistory(projectId, number, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: HistoryPage): string | null => last.nextCursor,
  })

/** Commentaires du ticket, du plus ancien au plus récent, par pages. */
export const useCommentsQuery = (
  projectId: string,
  number: number,
): UseInfiniteQueryResult<InfiniteData<CommentPage, string | null>, Error> =>
  useInfiniteQuery<
    CommentPage,
    Error,
    InfiniteData<CommentPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: ISSUE_KEYS.comments(projectId, number),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<CommentPage> =>
      fetchComments(projectId, number, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: CommentPage): string | null => last.nextCursor,
  })

export const useAttachmentsQuery = (
  projectId: string,
  number: number,
): UseQueryResult<Attachment[], Error> =>
  useQuery<Attachment[], Error>({
    queryKey: ISSUE_KEYS.attachments(projectId, number),
    queryFn: (): Promise<Attachment[]> => fetchAttachments(projectId, number),
  })

export const useLinksQuery = (
  projectId: string,
  number: number,
): UseQueryResult<IssueLink[], Error> =>
  useQuery<IssueLink[], Error>({
    queryKey: ISSUE_KEYS.links(projectId, number),
    queryFn: (): Promise<IssueLink[]> => fetchLinks(projectId, number),
  })

export const useCitedPagesQuery = (
  projectId: string,
  number: number,
): UseQueryResult<ReferenceItem[], Error> =>
  useQuery<ReferenceItem[], Error>({
    queryKey: ISSUE_KEYS.citedPages(projectId, number),
    queryFn: (): Promise<ReferenceItem[]> => fetchCitedPages(projectId, number),
  })
