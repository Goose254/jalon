// -- Imports bibliothèques --
import type { FlowGroup, ReportMetric } from '@jalon/shared'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { OVERVIEW_KEYS } from '@/services/overview/overviewKeys'
import {
  fetchBurndown,
  fetchCumulativeFlow,
  fetchCycleTime,
  fetchReportsIndex,
  fetchVelocity,
  fetchVersionReport,
} from '@/services/overview/reports.service'
import type {
  Burndown,
  CumulativeFlow,
  CycleTime,
  ReportRange,
  ReportsIndex,
  Velocity,
  VersionReport,
} from '@/types/overview/reports.types'

/** Durée de fraîcheur des rapports, en millisecondes : celle du cache du serveur. */
const REPORT_STALE_MS: number = 60_000

/** Ce que le projet permet de mesurer ; les onglets en dépendent, une erreur cache simplement l'onglet. */
export const useReportsIndexQuery = (projectId: string): UseQueryResult<ReportsIndex, Error> =>
  useQuery<ReportsIndex, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'index', null),
    queryFn: (): Promise<ReportsIndex> => fetchReportsIndex(projectId),
    staleTime: REPORT_STALE_MS,
    retry: false,
  })

export const useBurndownQuery = (
  projectId: string,
  sprintId: string | null,
  metric: ReportMetric,
  enabled: boolean,
): UseQueryResult<Burndown, Error> =>
  useQuery<Burndown, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'burndown', { sprintId, metric }),
    queryFn: (): Promise<Burndown> => fetchBurndown(projectId, sprintId, metric),
    staleTime: REPORT_STALE_MS,
    enabled,
  })

export const useVelocityQuery = (projectId: string): UseQueryResult<Velocity, Error> =>
  useQuery<Velocity, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'velocity', null),
    queryFn: (): Promise<Velocity> => fetchVelocity(projectId),
    staleTime: REPORT_STALE_MS,
  })

export const useCumulativeFlowQuery = (
  projectId: string,
  range: ReportRange,
  group: FlowGroup,
): UseQueryResult<CumulativeFlow, Error> =>
  useQuery<CumulativeFlow, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'flow', { range, group }),
    queryFn: (): Promise<CumulativeFlow> => fetchCumulativeFlow(projectId, range, group),
    staleTime: REPORT_STALE_MS,
  })

export const useCycleTimeQuery = (
  projectId: string,
  range: ReportRange,
): UseQueryResult<CycleTime, Error> =>
  useQuery<CycleTime, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'cycle', range),
    queryFn: (): Promise<CycleTime> => fetchCycleTime(projectId, range),
    staleTime: REPORT_STALE_MS,
  })

export const useVersionReportQuery = (
  projectId: string,
  versionId: string | null,
  metric: ReportMetric,
): UseQueryResult<VersionReport, Error> =>
  useQuery<VersionReport, Error>({
    queryKey: OVERVIEW_KEYS.report(projectId, 'version', { versionId, metric }),
    queryFn: (): Promise<VersionReport> => fetchVersionReport(projectId, versionId ?? '', metric),
    staleTime: REPORT_STALE_MS,
    enabled: versionId !== null,
  })
