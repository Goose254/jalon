// -- Imports bibliothèques --
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'

// -- Imports internes --
import {
  DEFAULT_SSO_LABEL,
  parseAuthMethods,
  parseLoginResponse,
} from '@/schemas/auth/login.schemas'
import { apiClient, ApiClientError } from '@/services/api/client'
import { OWN_401 } from '@/services/auth/request.constants'
import { promptAuthentication } from '@/services/auth/webauthn.service'
import type { AuthMethods, LoginCredentials, LoginResponse } from '@/types/auth/login.types'

/** Clé de cache des méthodes de connexion. */
export const AUTH_METHODS_QUERY_KEY: readonly string[] = ['auth', 'methods']

/** Adresse de départ de la connexion par GitLab : une navigation, jamais un appel de l'interface. */
const OIDC_START_PATH: string = '/api/auth/oidc/start'

/** Demande les méthodes offertes ; une route absente (404) ne propose que le mot de passe. */
export const fetchAuthMethods = async (): Promise<AuthMethods> => {
  try {
    return parseAuthMethods(await apiClient.get<unknown>('/auth/methods', OWN_401))
  } catch (error: unknown) {
    if (error instanceof ApiClientError && error.status === 404) {
      return { password: true, gitlab: false, ssoLabel: DEFAULT_SSO_LABEL }
    }

    throw error
  }
}

/** Envoie la personne vers le fournisseur d'identité ; avec un jeton d'invitation, le compte invité est rattaché. */
export const startOidcSignIn = (invitationToken?: string): void => {
  const query: string =
    invitationToken === undefined ? '' : `?invitation=${encodeURIComponent(invitationToken)}`
  window.location.assign(`${OIDC_START_PATH}${query}`)
}

/** Premier pas : l'adresse et le mot de passe ouvrent l'état en attente (cookie) et listent les seconds facteurs. */
export const submitCredentials = async (credentials: LoginCredentials): Promise<LoginResponse> =>
  parseLoginResponse(await apiClient.post<unknown>('/auth/login', credentials, OWN_401))

/** Second pas par le code de l'application d'authentification. */
export const submitTotpCode = (code: string): Promise<void> =>
  apiClient.post<void>('/auth/login/totp', { code }, OWN_401)

/** Second pas par un code de secours. */
export const submitRecoveryCode = (code: string): Promise<void> =>
  apiClient.post<void>('/auth/login/recovery', { code }, OWN_401)

/** Second pas par clé d'accès : options du serveur, invite du navigateur, puis vérification. */
export const signInWithPasskey = async (): Promise<void> => {
  const options: PublicKeyCredentialRequestOptionsJSON =
    await apiClient.post<PublicKeyCredentialRequestOptionsJSON>(
      '/auth/login/passkey/options',
      undefined,
      OWN_401,
    )
  const assertion: AuthenticationResponseJSON = await promptAuthentication(options)

  await apiClient.post<void>('/auth/login/passkey/verify', { response: assertion }, OWN_401)
}
