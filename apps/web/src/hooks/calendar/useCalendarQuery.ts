// -- Imports bibliothèques --
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchCalendar } from '@/services/calendar/calendar.service'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import type { CalendarData, CalendarRequest } from '@/types/calendar/calendar.types'

/**
 * Le calendrier d'une période ; la période précédente reste affichée pendant la lecture de la suivante. Toute écriture
 * sur un ticket du projet (ou de n'importe quel projet, pour le calendrier personnel) le relit.
 */
export const useCalendarQuery = (request: CalendarRequest): UseQueryResult<CalendarData, Error> =>
  useQuery<CalendarData, Error>({
    queryKey: ISSUE_KEYS.calendar(request.projectId, request),
    queryFn: (): Promise<CalendarData> => fetchCalendar(request),
    placeholderData: keepPreviousData,
  })
