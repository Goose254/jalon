// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { ASSISTANT_KEYS } from '@/services/assistants/assistantKeys'
import { fetchConsentRequest } from '@/services/assistants/assistants.service'
import type { ConsentRequest } from '@/types/assistants/assistants.types'

/** La demande en attente, lue une fois : un refus (session absente, demande expirée) n'est pas réessayé. */
export const useConsentRequest = (requestId: string): UseQueryResult<ConsentRequest, Error> =>
  useQuery<ConsentRequest, Error>({
    queryKey: ASSISTANT_KEYS.request(requestId),
    queryFn: (): Promise<ConsentRequest> => fetchConsentRequest(requestId),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
