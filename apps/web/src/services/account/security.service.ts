// -- Imports internes --
import {
  parseNewRecoveryCodes,
  parseSecuritySummary,
  parseTotpSecret,
} from '@/schemas/account/security.schemas'
import { apiClient } from '@/services/api/client'
import type {
  NewRecoveryCodes,
  PasswordChange,
  SecuritySummary,
  TotpConfirmation,
  TotpSecret,
} from '@/types/account/security.types'

/** Lit l'état de sécurité du compte connecté. */
export const fetchSecuritySummary = async (): Promise<SecuritySummary> =>
  parseSecuritySummary(await apiClient.get<unknown>('/account/security'))

/** Change le mot de passe ; le serveur ferme les autres sessions. */
export const changePassword = async (change: PasswordChange): Promise<void> => {
  await apiClient.post<unknown>('/account/password', change)
}

/** Démarre le remplacement de l'application d'authentification : nouveau secret, l'ancien reste valable. */
export const startTotpReplacement = async (currentPassword: string): Promise<TotpSecret> =>
  parseTotpSecret(await apiClient.post<unknown>('/account/totp/start', { currentPassword }))

/** Confirme l'application d'authentification de remplacement par un premier code. */
export const confirmTotpReplacement = async (confirmation: TotpConfirmation): Promise<void> => {
  await apiClient.post<unknown>('/account/totp/confirm', confirmation)
}

/** Retire l'application d'authentification ; 409 si c'est le dernier second facteur. */
export const removeTotp = async (currentPassword: string): Promise<void> => {
  await apiClient.delete<unknown>('/account/totp', { body: { currentPassword } })
}

/** Remplace les codes de secours : dix nouveaux codes, remis une seule fois. */
export const regenerateRecoveryCodes = async (currentPassword: string): Promise<NewRecoveryCodes> =>
  parseNewRecoveryCodes(
    await apiClient.post<unknown>('/account/recovery-codes/regenerate', { currentPassword }),
  )
