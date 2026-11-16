// -- Imports bibliothèques --
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/browser'

/** Vrai quand le navigateur sait proposer une clé d'accès. */
export const isPasskeySupported = (): boolean => browserSupportsWebAuthn()

/** Ouvre l'invite du navigateur pour prouver la possession d'une clé d'accès. */
export const promptAuthentication = (
  optionsJSON: PublicKeyCredentialRequestOptionsJSON,
): Promise<AuthenticationResponseJSON> => startAuthentication({ optionsJSON })

/** Ouvre l'invite du navigateur pour créer une clé d'accès. */
export const promptRegistration = (
  optionsJSON: PublicKeyCredentialCreationOptionsJSON,
): Promise<RegistrationResponseJSON> => startRegistration({ optionsJSON })
