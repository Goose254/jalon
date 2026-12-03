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
  ReauthProof,
  SecuritySummary,
  TotpConfirmation,
  TotpSecret,
} from '@/types/account/security.types'

/** Lit l'état de sécurité du compte connecté. */
export const fetchSecuritySummary = async (): Promise<SecuritySummary> =>
  parseSecuritySummary(await apiClient.get<unknown>('/account/security'))

/** Change le mot de passe, ou définit le premier ; le serveur ferme les autres sessions. */
export const changePassword = async ({ proof, newPassword }: PasswordChange): Promise<void> => {
  await apiClient.post<unknown>('/account/password', { ...proof, newPassword })
}

/** Démarre le remplacement de l'application d'authentification : nouveau secret, l'ancien reste valable. */
export const startTotpReplacement = async (proof: ReauthProof): Promise<TotpSecret> =>
  parseTotpSecret(await apiClient.post<unknown>('/account/totp/start', proof))

/** Confirme l'application d'authentification de remplacement par un premier code. */
export const confirmTotpReplacement = async ({ proof, code }: TotpConfirmation): Promise<void> => {
  await apiClient.post<unknown>('/account/totp/confirm', { ...proof, code })
}

/** Retire l'application d'authentification ; 409 si c'est le dernier second facteur. */
export const removeTotp = async (proof: ReauthProof): Promise<void> => {
  await apiClient.delete<unknown>('/account/totp', { body: proof })
}

/** Remplace les codes de secours : dix nouveaux codes, remis une seule fois. */
export const regenerateRecoveryCodes = async (proof: ReauthProof): Promise<NewRecoveryCodes> =>
  parseNewRecoveryCodes(await apiClient.post<unknown>('/account/recovery-codes/regenerate', proof))
