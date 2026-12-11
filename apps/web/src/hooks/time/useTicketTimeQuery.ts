// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchTicketTime } from '@/services/time/time.service'
import { TIME_KEYS } from '@/services/time/timeKeys'
import type { TicketTime } from '@/types/time/time.types'

/** Le temps d'un ticket ; `enabled` à faux (projet sans suivi) ne lance pas la requête. */
export const useTicketTimeQuery = (
  projectId: string,
  number: number,
  enabled: boolean,
): UseQueryResult<TicketTime, Error> =>
  useQuery<TicketTime, Error>({
    queryKey: TIME_KEYS.ticket(projectId, number),
    queryFn: (): Promise<TicketTime> => fetchTicketTime(projectId, number),
    enabled,
  })
