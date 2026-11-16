// -- Imports internes --
import { parseRevokedSessions, parseSessions } from '@/schemas/account/sessions.schemas'
import { apiClient } from '@/services/api/client'
import type { AccountSession, RevokedSessions } from '@/types/account/sessions.types'

/** Lit les sessions ouvertes du compte connecté, la plus récente d'abord. */
export const fetchSessions = async (): Promise<AccountSession[]> =>
  parseSessions(await apiClient.get<unknown>('/account/sessions'))

/** Ferme une session par sa référence. */
export const revokeSession = async (ref: string): Promise<void> => {
  await apiClient.delete<unknown>(`/account/sessions/${encodeURIComponent(ref)}`)
}

/** Ferme toutes les sessions sauf la courante ; renvoie leur nombre. */
export const revokeOtherSessions = async (): Promise<RevokedSessions> =>
  parseRevokedSessions(await apiClient.post<unknown>('/account/sessions/revoke-others'))
