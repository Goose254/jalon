// -- Imports internes --
import {
  parseConnections,
  parseConsentOutcome,
  parseConsentRequest,
  parseMyAssistants,
} from '@/schemas/assistants/assistants.schemas'
import { apiClient } from '@/services/api/client'
import type {
  ConnectedAssistant,
  ConsentDecision,
  ConsentOutcome,
  ConsentRequest,
  MyAssistants,
} from '@/types/assistants/assistants.types'

const userPath = (userId: string): string => `/admin/users/${encodeURIComponent(userId)}/assistants`

/** Assistants connectés au compte de la personne connectée, et l'état du réglage de l'instance. */
export const fetchMyAssistants = async (): Promise<MyAssistants> =>
  parseMyAssistants(await apiClient.get<unknown>('/account/assistants'))

/** Révoque un assistant du compte de la personne connectée. */
export const revokeMyAssistant = async (id: string): Promise<void> => {
  await apiClient.delete<unknown>(`/account/assistants/${encodeURIComponent(id)}`)
}

/** Assistants connectés d'un compte, pour l'administration. */
export const fetchUserAssistants = async (userId: string): Promise<ConnectedAssistant[]> =>
  parseConnections(await apiClient.get<unknown>(userPath(userId)))

/** Révoque un assistant d'un compte, pour l'administration. */
export const revokeUserAssistant = async (userId: string, id: string): Promise<void> => {
  await apiClient.delete<unknown>(`${userPath(userId)}/${encodeURIComponent(id)}`)
}

/** La demande d'autorisation en attente ; un 401 est rendu à l'écran, qui envoie à la connexion. */
export const fetchConsentRequest = async (id: string): Promise<ConsentRequest> =>
  parseConsentRequest(
    await apiClient.get<unknown>(`/assistants/requests/${encodeURIComponent(id)}`, {
      redirectOnAuthError: false,
    }),
  )

/** La décision de la personne : l'adresse vers laquelle le navigateur repart. */
export const decideConsent = async (
  id: string,
  decision: ConsentDecision,
): Promise<ConsentOutcome> =>
  parseConsentOutcome(
    await apiClient.post<unknown>(
      `/assistants/requests/${encodeURIComponent(id)}/decision`,
      decision,
      { redirectOnAuthError: false },
    ),
  )
