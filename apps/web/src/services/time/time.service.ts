// -- Imports bibliothèques --
import type { TimeReportGroup } from '@jalon/shared'

// -- Imports internes --
import { parseTicketTime, parseTimeReport, parseWorkLog } from '@/schemas/time/time.schemas'
import { apiClient, ApiClientError } from '@/services/api/client'
import type { ReportRange } from '@/types/overview/reports.types'
import type {
  TicketTime,
  TimeReport,
  WorkLog,
  WorkLogChange,
  WorkLogInput,
} from '@/types/time/time.types'

const timePath = (projectId: string, number: number): string =>
  `/projects/${encodeURIComponent(projectId)}/issues/${number}/time`

const reportPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/reports/time`

/** Le temps d'un ticket : sommes et saisies visibles. */
export const fetchTicketTime = async (projectId: string, number: number): Promise<TicketTime> =>
  parseTicketTime(await apiClient.get<unknown>(timePath(projectId, number)))

export const createWorkLog = async (
  projectId: string,
  number: number,
  input: WorkLogInput,
): Promise<WorkLog> =>
  parseWorkLog(await apiClient.post<unknown>(`${timePath(projectId, number)}/entries`, input))

export const updateWorkLog = async (
  projectId: string,
  number: number,
  { id, change }: WorkLogChange,
): Promise<WorkLog> =>
  parseWorkLog(
    await apiClient.patch<unknown>(
      `${timePath(projectId, number)}/entries/${encodeURIComponent(id)}`,
      change,
    ),
  )

export const deleteWorkLog = async (
  projectId: string,
  number: number,
  id: string,
): Promise<void> => {
  await apiClient.delete<void>(`${timePath(projectId, number)}/entries/${encodeURIComponent(id)}`)
}

/** Pose l'estimation en minutes, ou la retire avec `null` ; rend le temps du ticket à jour. */
export const setEstimate = async (
  projectId: string,
  number: number,
  minutes: number | null,
): Promise<TicketTime> =>
  parseTicketTime(
    await apiClient.put<unknown>(`${timePath(projectId, number)}/estimate`, { minutes }),
  )

export const fetchTimeReport = async (
  projectId: string,
  range: ReportRange,
  group: TimeReportGroup,
): Promise<TimeReport> =>
  parseTimeReport(
    await apiClient.get<unknown>(reportPath(projectId), { params: { ...range, group } }),
  )

/** Nom du fichier de l'en-tête `Content-Disposition` ; un nom neutre à défaut. */
const fileNameOf = (header: string | null): string =>
  /filename="([^"]+)"/.exec(header ?? '')?.[1] ?? 'temps.csv'

/** Télécharge l'export CSV de la période ; un refus est levé comme une erreur de l'API, pour être dit en clair. */
export const downloadTimeExport = async (projectId: string, range: ReportRange): Promise<void> => {
  const query: string = new URLSearchParams({ from: range.from, to: range.to }).toString()
  const response: Response = await fetch(`/api${reportPath(projectId)}/export?${query}`, {
    credentials: 'same-origin',
  })
  if (!response.ok) {
    const payload: unknown = await response.json().catch((): unknown => null)
    throw new ApiClientError(response.status, 'export', payload)
  }
  const blob: Blob = await response.blob()
  const link: HTMLAnchorElement = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileNameOf(response.headers.get('Content-Disposition'))
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(link.href)
}
