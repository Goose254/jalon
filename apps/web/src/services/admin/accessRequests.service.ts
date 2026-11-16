// -- Imports internes --
import { parseAccessRequest, parseAccessRequests } from '@/schemas/admin/requests.schemas'
import { apiClient } from '@/services/api/client'
import type { AccessDecision, AccessRequest } from '@/types/admin/requests.types'

/** Demandes d'accès, en attente et décidées. */
export const fetchAccessRequests = async (): Promise<AccessRequest[]> =>
  parseAccessRequests(await apiClient.get<unknown>('/admin/access-requests'))

export const decideAccessRequest = async (
  id: string,
  decision: AccessDecision,
): Promise<AccessRequest> =>
  parseAccessRequest(
    await apiClient.post<unknown>(`/admin/access-requests/${encodeURIComponent(id)}/${decision}`),
  )
