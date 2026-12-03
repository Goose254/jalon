// -- Imports bibliothèques --
import type { FlowGroup, ReportMetric } from '@jalon/shared'

// -- Imports internes --
import {
  parseBurndown,
  parseCumulativeFlow,
  parseCycleTime,
  parseReportsIndex,
  parseVelocity,
  parseVersionReport,
} from '@/schemas/overview/reports.schemas'
import { apiClient } from '@/services/api/client'
import type {
  Burndown,
  CumulativeFlow,
  CycleTime,
  ReportRange,
  ReportsIndex,
  Velocity,
  VersionReport,
} from '@/types/overview/reports.types'

const base = (projectId: string): string => `/projects/${encodeURIComponent(projectId)}/reports`

/** Ce que le projet permet de mesurer : sprints, versions, présence de tickets. */
export const fetchReportsIndex = async (projectId: string): Promise<ReportsIndex> =>
  parseReportsIndex(await apiClient.get<unknown>(base(projectId)))

export const fetchBurndown = async (
  projectId: string,
  sprintId: string | null,
  metric: ReportMetric,
): Promise<Burndown> =>
  parseBurndown(
    await apiClient.get<unknown>(`${base(projectId)}/burndown`, {
      params: { metric, ...(sprintId === null ? {} : { sprintId }) },
    }),
  )

export const fetchVelocity = async (projectId: string): Promise<Velocity> =>
  parseVelocity(await apiClient.get<unknown>(`${base(projectId)}/velocity`))

export const fetchCumulativeFlow = async (
  projectId: string,
  range: ReportRange,
  group: FlowGroup,
): Promise<CumulativeFlow> =>
  parseCumulativeFlow(
    await apiClient.get<unknown>(`${base(projectId)}/cumulative-flow`, {
      params: { from: range.from, to: range.to, group },
    }),
  )

export const fetchCycleTime = async (projectId: string, range: ReportRange): Promise<CycleTime> =>
  parseCycleTime(
    await apiClient.get<unknown>(`${base(projectId)}/cycle-time`, {
      params: { from: range.from, to: range.to },
    }),
  )

export const fetchVersionReport = async (
  projectId: string,
  versionId: string,
  metric: ReportMetric,
): Promise<VersionReport> =>
  parseVersionReport(
    await apiClient.get<unknown>(`${base(projectId)}/versions/${encodeURIComponent(versionId)}`, {
      params: { metric },
    }),
  )
