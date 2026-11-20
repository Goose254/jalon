// -- Imports bibliothèques --
import type {
  GeneralSettingsInput,
  MailSettingsInput,
  MailTestResult,
  OidcSettingsInput,
  OidcTestResult,
  SettingsView,
} from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'

/** Clé de cache des paramètres de l'instance. */
export const SETTINGS_QUERY_KEY: readonly string[] = ['admin', 'settings']

const BASE: string = '/admin/settings'

/** Lit les paramètres : valeurs, origine, verrous ; un secret ne se lit que « posé » ou non. */
export const fetchSettings = (): Promise<SettingsView> => apiClient.get<SettingsView>(BASE)

export const saveGeneralSettings = (input: GeneralSettingsInput): Promise<unknown> =>
  apiClient.put<unknown>(`${BASE}/general`, input)

export const saveMailSettings = (input: MailSettingsInput): Promise<unknown> =>
  apiClient.put<unknown>(`${BASE}/mail`, input)

export const clearMailSettings = (): Promise<unknown> => apiClient.delete<unknown>(`${BASE}/mail`)

/** Envoie un message d'essai à l'administrateur connecté ; ne rend que la classe du résultat. */
export const testMailSettings = async (): Promise<MailTestResult> =>
  (await apiClient.post<{ result: MailTestResult }>(`${BASE}/mail/test`)).result

export const saveSsoSettings = (input: OidcSettingsInput): Promise<unknown> =>
  apiClient.put<unknown>(`${BASE}/sso`, input)

export const clearSsoSettings = (): Promise<unknown> => apiClient.delete<unknown>(`${BASE}/sso`)

/** Essaie un émetteur (celui du brouillon, sinon celui qui est enregistré) ; ne rend que la classe du résultat. */
export const testSsoSettings = async (issuer?: string): Promise<OidcTestResult> =>
  (
    await apiClient.post<{ result: OidcTestResult }>(
      `${BASE}/sso/test`,
      issuer === undefined ? {} : { issuer },
    )
  ).result
