// -- Imports bibliothèques --
import type {
  InboundLogPage,
  InboundMailSettingsInput,
  InboundMailSettingsView,
  InboundTestResult,
} from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'

/** Clé de cache de la section du courriel entrant et de son journal. */
export const INBOUND_MAIL_QUERY_KEY: readonly string[] = ['admin', 'inbound-mail']

const BASE: string = '/admin/inbound-mail'

/** Lit la section : valeurs, dernière relève ; le mot de passe ne se lit que « posé » ou non. */
export const fetchInboundMail = (): Promise<InboundMailSettingsView> =>
  apiClient.get<InboundMailSettingsView>(BASE)

export const saveInboundMail = (input: InboundMailSettingsInput): Promise<unknown> =>
  apiClient.put<unknown>(BASE, input)

/** Se connecte à la boîte enregistrée ; ne rend que la classe du résultat. */
export const testInboundMail = async (): Promise<InboundTestResult> =>
  (await apiClient.post<{ result: InboundTestResult }>(`${BASE}/test`)).result

/** Une page du journal des messages reçus, du plus récent au plus ancien. */
export const fetchInboundLog = (cursor: string | null): Promise<InboundLogPage> =>
  apiClient.get<InboundLogPage>(
    cursor === null ? `${BASE}/log` : `${BASE}/log?cursor=${encodeURIComponent(cursor)}`,
  )
