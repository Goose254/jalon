// -- Imports bibliothèques --
import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'

// -- Imports internes --
import {
  parseInvitation,
  parseRecoveryCodes,
  parseTotpEnrollment,
} from '@/schemas/auth/enrollment.schemas'
import { apiClient } from '@/services/api/client'
import { OWN_401 } from '@/services/auth/request.constants'
import { promptRegistration } from '@/services/auth/webauthn.service'
import type { Invitation, RecoveryCodes, TotpEnrollment } from '@/types/auth/enrollment.types'

/** Clé de cache d'une invitation. */
export const invitationQueryKey = (token: string): readonly string[] => [
  'auth',
  'invitation',
  token,
]

const invitationPath = (token: string): string => `/auth/invitations/${encodeURIComponent(token)}`

/** Lit le lien reçu ; un lien mort répond 404. */
export const fetchInvitation = async (token: string): Promise<Invitation> =>
  parseInvitation(await apiClient.get<unknown>(invitationPath(token), OWN_401))

/** Fixe le mot de passe du compte et ouvre l'étape d'enrôlement (cookie en attente). */
export const setInvitationPassword = (token: string, password: string): Promise<unknown> =>
  apiClient.post<unknown>(`${invitationPath(token)}/password`, { password }, OWN_401)

/** Démarre l'enrôlement de l'application d'authentification : secret et adresse du code QR. */
export const startTotpEnrollment = async (): Promise<TotpEnrollment> =>
  parseTotpEnrollment(
    await apiClient.post<unknown>('/auth/enrollment/totp/start', undefined, OWN_401),
  )

/** Confirme l'application d'authentification par un premier code ; renvoie les codes de secours. */
export const confirmTotpEnrollment = async (code: string): Promise<RecoveryCodes> =>
  parseRecoveryCodes(
    await apiClient.post<unknown>('/auth/enrollment/totp/confirm', { code }, OWN_401),
  )

/** Enregistre une clé d'accès : options du serveur, invite du navigateur, puis vérification. */
export const enrollPasskey = async (): Promise<RecoveryCodes> => {
  const options: PublicKeyCredentialCreationOptionsJSON =
    await apiClient.post<PublicKeyCredentialCreationOptionsJSON>(
      '/auth/enrollment/passkey/options',
      undefined,
      OWN_401,
    )
  const attestation: RegistrationResponseJSON = await promptRegistration(options)

  return parseRecoveryCodes(
    await apiClient.post<unknown>(
      '/auth/enrollment/passkey/verify',
      { response: attestation },
      OWN_401,
    ),
  )
}

/** Active le compte et ouvre la session. */
export const completeEnrollment = (): Promise<unknown> =>
  apiClient.post<unknown>('/auth/enrollment/complete', { acknowledged: true }, OWN_401)
