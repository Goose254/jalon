// -- Imports internes --
import type { OAuthErrorCode } from './oauth-errors.js'
import { SCOPE_READ, SCOPE_WRITE } from './oauth.constants.js'
import type { OAuthClientRecord } from './oauth.types.js'
import { isRedirectAllowed, matchRedirectUri } from './redirect-uri.js'
import type { RedirectPolicy } from './redirect-uri.js'

/** Défi PKCE S256 : l'empreinte SHA-256 en base64url, 43 caractères (RFC 7636). */
const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/

/** `state` est renvoyé tel quel au client : borné et en ASCII visible. */
const STATE_PATTERN = /^[\x20-\x7e]{1,1024}$/

const MAX_SCOPE_LENGTH = 1000

/** Une demande d'autorisation jugée, avant que la personne ne décide. */
export type AuthorizationOutcome =
  /**
   * Client inconnu, adresse de retour inconnue ou plus permise, type de réponse absent ou autre que `code` : l'erreur se
   * montre sur une page de Jalon, jamais par une redirection, et la page ne dit pas laquelle de ces fautes a été vue.
   */
  | { kind: 'page' }
  /** Une autre faute, une fois le client, l'adresse et le type de réponse établis : rendue au client par son adresse. */
  | { kind: 'redirect'; target: string; error: OAuthErrorCode; state: string | null }
  | {
      kind: 'valid'
      redirectUri: string
      redirectTarget: string
      codeChallenge: string
      state: string | null
      offersWrite: boolean
    }

/** Une valeur de la chaîne de requête : une chaîne seule ; un paramètre répété ou structuré vaut une faute. */
const single = (query: Record<string, unknown>, name: string): string | undefined | null => {
  const value = query[name]
  if (value === undefined) {
    return undefined
  }

  return typeof value === 'string' ? value : null
}

/**
 * Vrai quand le client peut recevoir l'écriture : il l'a demandée, ou il n'a demandé aucune portée que le serveur
 * connaît (une portée inconnue est ignorée, comme la RFC 6749 le permet).
 */
const writeOffered = (scope: string | undefined): boolean => {
  const asked = (scope ?? '').split(' ').filter((value) => value !== '')
  const known = asked.filter((value) => value === SCOPE_READ || value === SCOPE_WRITE)

  return known.length === 0 || known.includes(SCOPE_WRITE)
}

/**
 * Juge une demande d'autorisation avant de rien montrer. Le client, l'adresse de retour (inscrite et encore permise) et
 * le type de réponse d'abord : tant qu'ils ne sont pas établis, aucune redirection, si bien qu'un lien vers Jalon ne
 * renvoie jamais seul vers une adresse inscrite par n'importe qui. Ensuite `state`, le défi PKCE (S256 seul), la
 * ressource (l'adresse du serveur MCP de cette instance, exactement) et la portée.
 */
export const judgeAuthorization = (
  query: Record<string, unknown>,
  client: OAuthClientRecord,
  resource: string,
  policy: RedirectPolicy,
): AuthorizationOutcome => {
  const redirectUri = single(query, 'redirect_uri')
  if (single(query, 'client_id') !== client.clientId || typeof redirectUri !== 'string') {
    return { kind: 'page' }
  }
  const target = matchRedirectUri(redirectUri, client.redirectUris)
  if (
    target === null ||
    !isRedirectAllowed(target, policy) ||
    single(query, 'response_type') !== 'code'
  ) {
    return { kind: 'page' }
  }
  const rawState = single(query, 'state')
  const state = typeof rawState === 'string' && STATE_PATTERN.test(rawState) ? rawState : null
  const fail = (error: OAuthErrorCode): AuthorizationOutcome => ({
    kind: 'redirect',
    target,
    error,
    state,
  })
  if (rawState === null || (typeof rawState === 'string' && state === null)) {
    return fail('invalid_request')
  }
  const challenge = single(query, 'code_challenge')
  if (
    typeof challenge !== 'string' ||
    !CHALLENGE_PATTERN.test(challenge) ||
    single(query, 'code_challenge_method') !== 'S256'
  ) {
    return fail('invalid_request')
  }
  if (single(query, 'resource') !== resource) {
    return fail('invalid_target')
  }
  const scope = single(query, 'scope')
  if (scope === null || (scope !== undefined && scope.length > MAX_SCOPE_LENGTH)) {
    return fail('invalid_scope')
  }

  return {
    kind: 'valid',
    redirectUri,
    redirectTarget: target,
    codeChallenge: challenge,
    state,
    offersWrite: writeOffered(scope),
  }
}

/** L'adresse de retour du client, avec les paramètres donnés et l'émetteur (RFC 9207). */
export const redirectWith = (
  target: string,
  params: Record<string, string | null>,
  issuer: string,
): string => {
  const url = new URL(target)
  for (const [name, value] of Object.entries(params)) {
    if (value !== null) {
      url.searchParams.set(name, value)
    }
  }
  url.searchParams.set('iss', issuer)

  return url.href
}
