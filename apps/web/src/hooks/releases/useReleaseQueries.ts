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
import { fetchEpicProgress, fetchRoadmap } from '@/services/releases/epics.service'
import { RELEASE_KEYS } from '@/services/releases/releaseKeys'
import { fetchSprintChoices } from '@/services/releases/sprints.service'
import {
  fetchVersionIssues,
  fetchVersions,
  fetchVersionSummary,
} from '@/services/releases/versions.service'
import type {
  EpicPage,
  Roadmap,
  SprintChoice,
  Version,
  VersionIssuePage,
  VersionSummary,
} from '@/types/releases/releases.types'

/** Versions du projet, archivées comprises ; `enabled` retient la requête tant qu'on n'en a pas besoin. */
export const useVersionsQuery = (
  projectId: string,
  enabled: boolean = true,
): UseQueryResult<Version[], Error> =>
  useQuery<Version[], Error>({
    queryKey: RELEASE_KEYS.versions(projectId),
    queryFn: (): Promise<Version[]> => fetchVersions(projectId),
    enabled,
  })

/** Tickets d'une version par pages à curseur. */
export const useVersionIssuesQuery = (
  projectId: string,
  versionId: string,
): UseInfiniteQueryResult<InfiniteData<VersionIssuePage, string | null>, Error> =>
  useInfiniteQuery<
    VersionIssuePage,
    Error,
    InfiniteData<VersionIssuePage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: RELEASE_KEYS.versionIssues(projectId, versionId),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<VersionIssuePage> =>
      fetchVersionIssues(projectId, versionId, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: VersionIssuePage): string | null => last.nextCursor,
  })

/** Résumé de livraison d'une version ; `enabled` le retient tant que la section est fermée. */
export const useVersionSummaryQuery = (
  projectId: string,
  versionId: string,
  enabled: boolean = true,
): UseQueryResult<VersionSummary, Error> =>
  useQuery<VersionSummary, Error>({
    queryKey: RELEASE_KEYS.versionSummary(projectId, versionId),
    queryFn: (): Promise<VersionSummary> => fetchVersionSummary(projectId, versionId),
    enabled,
  })

/** Epics du projet avec leur avancement. */
export const useEpicProgressQuery = (projectId: string): UseQueryResult<EpicPage, Error> =>
  useQuery<EpicPage, Error>({
    queryKey: RELEASE_KEYS.epics(projectId),
    queryFn: (): Promise<EpicPage> => fetchEpicProgress(projectId),
    placeholderData: keepPreviousData,
  })

/** Epics et versions datés de la feuille de route. */
export const useRoadmapQuery = (projectId: string): UseQueryResult<Roadmap, Error> =>
  useQuery<Roadmap, Error>({
    queryKey: RELEASE_KEYS.roadmap(projectId),
    queryFn: (): Promise<Roadmap> => fetchRoadmap(projectId),
  })

/** Sprints d'un projet à sprints, pour choisir celui d'un ticket ; la requête n'a lieu que si `enabled`. */
export const useSprintChoicesQuery = (
  projectId: string,
  enabled: boolean,
): UseQueryResult<SprintChoice[], Error> =>
  useQuery<SprintChoice[], Error>({
    queryKey: RELEASE_KEYS.sprints(projectId),
    queryFn: (): Promise<SprintChoice[]> => fetchSprintChoices(projectId),
    enabled,
  })
