// -- Imports internes --
import { parseIdentity, parseProviderUrl } from '@/schemas/account/identity.schemas'
import { apiClient } from '@/services/api/client'
import type { LinkedIdentity } from '@/types/account/identity.types'
import type { ReauthProof } from '@/types/account/security.types'

/** Lit l'identité du fournisseur rattachée au compte, ou null. */
export const fetchIdentity = async (): Promise<LinkedIdentity | null> =>
  parseIdentity(await apiClient.get<unknown>('/account/identity'))

/** Démarre l'association : le mot de passe actuel est confirmé, l'adresse du fournisseur est rendue. */
export const startIdentityLink = async (currentPassword: string): Promise<string> =>
  parseProviderUrl(await apiClient.post<unknown>('/account/identity/link', { currentPassword }))

/** Dissocie le compte du fournisseur ; 409 quand il ne resterait aucun moyen de se connecter. */
export const removeIdentity = async (proof: ReauthProof): Promise<void> => {
  await apiClient.delete<unknown>('/account/identity', { body: proof })
}

/** Démarre une nouvelle authentification auprès du fournisseur : l'adresse où envoyer le navigateur est rendue. */
export const startIdentityReauth = async (): Promise<string> =>
  parseProviderUrl(await apiClient.post<unknown>('/account/identity/reauth'))

/** Envoie le navigateur chez le fournisseur : une navigation, le retour se fait sur la page du compte. */
export const goToProvider = (url: string): void => {
  window.location.assign(url)
}
