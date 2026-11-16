// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { DecisionMutation, DecisionVariables } from '@/hooks/admin/types'
import { useAdminMutation } from '@/hooks/admin/useAdminMutation'
import { decideAccessRequest, fetchAccessRequests } from '@/services/admin/accessRequests.service'
import { ADMIN_KEYS } from '@/services/admin/adminKeys'
import type { AccessRequest } from '@/types/admin/requests.types'

export const useAccessRequestsQuery = (): UseQueryResult<AccessRequest[], Error> =>
  useQuery<AccessRequest[], Error>({
    queryKey: ADMIN_KEYS.requests,
    queryFn: fetchAccessRequests,
  })

/** Approuve ou refuse une demande ; une approbation crée le compte, la liste des comptes est invalidée aussi. */
export const useDecideAccessRequest = (): DecisionMutation =>
  useAdminMutation(({ id, decision }: DecisionVariables): Promise<AccessRequest> =>
    decideAccessRequest(id, decision),
  )
