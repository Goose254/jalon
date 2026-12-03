// -- Imports internes --
import { parsePreferences, parseProfile } from '@/schemas/account/profile.schemas'
import { apiClient } from '@/services/api/client'
import type {
  AccountPreferences,
  AccountProfile,
  EmailChangeRequest,
  PreferencesChange,
  ProfileChange,
} from '@/types/account/profile.types'

/** Lit le profil du compte connecté. */
export const fetchProfile = async (): Promise<AccountProfile> =>
  parseProfile(await apiClient.get<unknown>('/account/profile'))

/** Change le profil ; le serveur recompose le nom affiché et rend le profil à jour. */
export const updateProfile = async (change: ProfileChange): Promise<AccountProfile> =>
  parseProfile(await apiClient.patch<unknown>('/account/profile', change))

/** Demande le changement d'adresse : la réponse est la même que l'adresse soit libre ou non. */
export const requestEmailChange = async (request: EmailChangeRequest): Promise<void> => {
  await apiClient.post<unknown>('/account/email/change', request)
}

/** Confirme le changement d'adresse avec le jeton du lien reçu ; 404 quand le lien ne vaut plus. */
export const confirmEmailChange = async (token: string): Promise<void> => {
  await apiClient.post<unknown>('/account/email/confirm', { token })
}

/** Lit les préférences d'affichage du compte. */
export const fetchPreferences = async (): Promise<AccountPreferences> =>
  parsePreferences(await apiClient.get<unknown>('/account/preferences'))

/** Change les préférences d'affichage. */
export const updatePreferences = async (change: PreferencesChange): Promise<AccountPreferences> =>
  parsePreferences(await apiClient.patch<unknown>('/account/preferences', change))

/** Renomme une clé d'accès du compte. */
export const renamePasskey = async (id: string, name: string): Promise<void> => {
  await apiClient.patch<unknown>(`/account/passkeys/${encodeURIComponent(id)}`, { name })
}
