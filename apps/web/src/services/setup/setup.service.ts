// -- Imports bibliothèques --
import { SETUP_TOKEN_HEADER } from '@jalon/shared'
import type { MailTestResult, SetupState } from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'
import { OWN_401 } from '@/services/auth/request.constants'
import type {
  SetupAdministratorInput,
  SetupInstanceInput,
  SetupMailInput,
} from '@/types/setup/setup.types'

/** Clé de cache de l'état de l'installation. */
export const SETUP_STATE_QUERY_KEY: readonly string[] = ['setup', 'state']

const config = (
  token: string,
): { headers: Record<string, string>; redirectOnAuthError: false } => ({
  ...OWN_401,
  headers: { [SETUP_TOKEN_HEADER]: token },
})

/** Diagnostics et avancement ; un jeton faux, expiré ou une installation finie répondent 404. */
export const fetchSetupState = (token: string): Promise<SetupState> =>
  apiClient.get<SetupState>('/setup/state', config(token))

/** Enregistre le nom, le fuseau et le format de date. */
export const saveSetupInstance = (token: string, input: SetupInstanceInput): Promise<unknown> =>
  apiClient.put<unknown>('/setup/instance', input, config(token))

/** Enregistre le courrier sortant. */
export const saveSetupMail = (token: string, input: SetupMailInput): Promise<unknown> =>
  apiClient.put<unknown>('/setup/mail', input, config(token))

/** Envoie un message d'essai ; ne rend que la classe du résultat. */
export const testSetupMail = async (token: string, to: string): Promise<MailTestResult> =>
  (await apiClient.post<{ result: MailTestResult }>('/setup/mail/test', { to }, config(token)))
    .result

/** Crée le premier administrateur ; rend le jeton de son invitation, consommé par les routes habituelles. */
export const createSetupAdministrator = async (
  token: string,
  input: SetupAdministratorInput,
): Promise<string> =>
  (await apiClient.post<{ invitationToken: string }>('/setup/administrator', input, config(token)))
    .invitationToken
