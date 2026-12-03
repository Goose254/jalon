// -- Imports bibliothèques --
import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'

// -- Imports internes --
import { parsePasskeys } from '@/schemas/account/passkeys.schemas'
import { apiClient } from '@/services/api/client'
import { promptRegistration } from '@/services/auth/webauthn.service'
import type { AccountPasskey, PasskeyRemoval } from '@/types/account/passkeys.types'
import type { ReauthProof } from '@/types/account/security.types'

/** Lit les clés d'accès du compte connecté. */
export const fetchPasskeys = async (): Promise<AccountPasskey[]> =>
  parsePasskeys(await apiClient.get<unknown>('/account/passkeys'))

/** Ajoute une clé d'accès : la preuve de présence (mot de passe actuel ou authentification récente) ouvre la cérémonie, puis l'invite du navigateur et la vérification la concluent. */
export const addPasskey = async (proof: ReauthProof): Promise<void> => {
  const options: PublicKeyCredentialCreationOptionsJSON =
    await apiClient.post<PublicKeyCredentialCreationOptionsJSON>('/account/passkeys/options', proof)
  const attestation: RegistrationResponseJSON = await promptRegistration(options)
  await apiClient.post<unknown>('/account/passkeys/verify', { response: attestation })
}

/** Retire une clé d'accès, confirmé par le mot de passe actuel ; 409 si c'est le dernier second facteur. */
export const removePasskey = async ({ id, proof }: PasskeyRemoval): Promise<void> => {
  await apiClient.delete<unknown>(`/account/passkeys/${encodeURIComponent(id)}`, { body: proof })
}
