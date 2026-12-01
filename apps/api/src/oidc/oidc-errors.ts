/*
 * Les échecs de l'échange avec le fournisseur d'identité : leur motif, tiré de l'erreur de la bibliothèque, et le code
 * d'erreur OAuth que le fournisseur annonce, gardé pour le journal d'audit seulement.
 */

// -- Imports bibliothèques --
import * as client from 'openid-client'

// -- Imports internes --
import type { OidcFailureReason } from './oidc.types.js'

/** Échec de l'échange avec le fournisseur ; le motif et le code d'erreur OAuth ne servent qu'au journal d'audit. */
export class OidcExchangeError extends Error {
  constructor(
    readonly reason: OidcFailureReason,
    readonly providerError?: string,
  ) {
    super(reason)
    this.name = 'OidcExchangeError'
  }
}

/** Vocabulaire des codes d'erreur OAuth (`invalid_client`, `invalid_grant`...) : minuscules et soulignés, jamais le texte libre. */
const OAUTH_ERROR_CODE = /^[a-z][a-z_]{0,39}$/

/** Le code d'erreur OAuth annoncé par le fournisseur, seulement s'il a la forme d'un code. */
export const oauthCodeOf = (error: unknown): string | undefined => {
  if (error instanceof OidcExchangeError) {
    return error.providerError
  }
  if (
    error instanceof client.ResponseBodyError ||
    error instanceof client.AuthorizationResponseError
  ) {
    return OAUTH_ERROR_CODE.test(error.error) ? error.error : undefined
  }
  // Un refus par défi d'authentification (401) porte son code dans l'en-tête, pas dans le corps.
  if (error instanceof client.WWWAuthenticateChallengeError) {
    const code = error.cause.map((challenge) => challenge.parameters['error']).find(Boolean)

    return typeof code === 'string' && OAUTH_ERROR_CODE.test(code) ? code : 'unauthorized_challenge'
  }

  return undefined
}

const PROTOCOL_ERROR_CODES = new Set([
  'OAUTH_RESPONSE_IS_NOT_JSON',
  'OAUTH_RESPONSE_IS_NOT_CONFORM',
  'OAUTH_PARSE_ERROR',
  'OAUTH_INVALID_RESPONSE',
])

export const TIMEOUT_NAMES = new Set(['AbortError', 'TimeoutError'])

export const reasonOf = (error: unknown): OidcFailureReason => {
  if (error instanceof client.AuthorizationResponseError) {
    return 'provider_error'
  }
  if (
    error instanceof client.ResponseBodyError ||
    error instanceof client.WWWAuthenticateChallengeError
  ) {
    return 'token_error'
  }
  if (error instanceof client.ClientError) {
    return error.code !== undefined && PROTOCOL_ERROR_CODES.has(error.code)
      ? 'token_error'
      : 'id_token_invalid'
  }
  // Une panne réseau ou un dépassement de délai : le fournisseur n'a pas répondu.
  if (error instanceof OidcExchangeError) {
    return error.reason
  }
  if (error instanceof TypeError || (error instanceof Error && TIMEOUT_NAMES.has(error.name))) {
    return 'provider_unavailable'
  }

  return 'id_token_invalid'
}
