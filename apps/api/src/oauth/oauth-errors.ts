// -- Imports bibliothèques --
import type { Response } from 'express'

/** Codes d'erreur OAuth que le serveur d'autorisation rend : ceux des RFC 6749, 7591, 7009 et 8707, rien d'autre. */
export type OAuthErrorCode =
  | 'invalid_request'
  | 'invalid_client'
  | 'invalid_grant'
  | 'unauthorized_client'
  | 'unsupported_grant_type'
  | 'unsupported_response_type'
  | 'unsupported_token_type'
  | 'invalid_scope'
  | 'invalid_target'
  | 'access_denied'
  | 'server_error'
  | 'temporarily_unavailable'
  | 'invalid_redirect_uri'
  | 'invalid_client_metadata'

/** Aucune réponse du serveur d'autorisation ne se met en cache : elles portent des jetons ou en parlent. */
export const noStore = (response: Response): void => {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Pragma', 'no-cache')
}

/**
 * Réponse d'erreur OAuth en JSON : le code standard et, au besoin, une phrase en ASCII pour le développeur du client.
 * Jamais une valeur reçue (jeton, code, vérificateur) dans la phrase.
 */
export const sendOAuthError = (
  response: Response,
  status: number,
  error: OAuthErrorCode,
  description?: string,
): void => {
  noStore(response)
  response
    .status(status)
    .json(description === undefined ? { error } : { error, error_description: description })
}
