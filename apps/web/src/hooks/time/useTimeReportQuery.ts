// -- Imports bibliothèques --
import type { TimeReportGroup } from '@jalon/shared'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchTimeReport } from '@/services/time/time.service'
import { TIME_KEYS } from '@/services/time/timeKeys'
import type { ReportRange } from '@/types/overview/reports.types'
import type { TimeReport } from '@/types/time/time.types'

/** Rapport de temps d'une période ; `enabled` à faux (période invalide) ne lance pas la requête. */
export const useTimeReportQuery = (
  projectId: string,
  range: ReportRange,
  group: TimeReportGroup,
  enabled: boolean,
): UseQueryResult<TimeReport, Error> =>
  useQuery<TimeReport, Error>({
    queryKey: TIME_KEYS.report(projectId, { ...range, group }),
    queryFn: (): Promise<TimeReport> => fetchTimeReport(projectId, range, group),
    enabled,
  })
