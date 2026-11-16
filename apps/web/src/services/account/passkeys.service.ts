// -- Imports bibliothèques --
import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'

// -- Imports internes --
import { parsePasskeys } from '@/schemas/account/passkeys.schemas'
import { apiClient } from '@/services/api/client'
import { promptRegistration } from '@/services/auth/webauthn.service'
import type { AccountPasskey } from '@/types/account/passkeys.types'

/** Lit les clés d'accès du compte connecté. */
export const fetchPasskeys = async (): Promise<AccountPasskey[]> =>
  parsePasskeys(await apiClient.get<unknown>('/account/passkeys'))

/** Ajoute une clé d'accès : options du serveur, invite du navigateur, puis vérification. */
export const addPasskey = async (): Promise<void> => {
  const options: PublicKeyCredentialCreationOptionsJSON =
    await apiClient.post<PublicKeyCredentialCreationOptionsJSON>('/account/passkeys/options')
  const attestation: RegistrationResponseJSON = await promptRegistration(options)
  await apiClient.post<unknown>('/account/passkeys/verify', { response: attestation })
}

/** Retire une clé d'accès ; 409 si c'est le dernier second facteur. */
export const removePasskey = async (id: string): Promise<void> => {
  await apiClient.delete<unknown>(`/account/passkeys/${encodeURIComponent(id)}`)
}
