// -- Imports internes --
import type { HookRejection } from './hook-rejection.js'

/** Famille d'un échec de GitLab : ce que l'appelant peut en conclure sans lire le contenu de la réponse. */
export type GitlabFailure =
  | 'unreachable'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rejected'
  | 'rate_limited'
  | 'server_error'
  | 'unsafe'

/** Famille d'un échec d'après le code HTTP ; 0 veut dire aucune réponse (réseau coupé ou délai dépassé). */
export const failureOfStatus = (status: number): GitlabFailure => {
  if (status === 0) {
    return 'unreachable'
  }
  if (status === 401) {
    return 'unauthorized'
  }
  if (status === 403) {
    return 'forbidden'
  }
  if (status === 404) {
    return 'not_found'
  }
  if (status === 409) {
    return 'conflict'
  }
  if (status === 429) {
    return 'rate_limited'
  }

  return status >= 500 ? 'server_error' : 'rejected'
}

/** Une requête à GitLab a échoué ; le message ne porte que la méthode, le chemin et la famille, jamais la réponse. */
export class GitlabRequestError extends Error {
  constructor(
    readonly status: number,
    readonly endpoint: string,
    readonly failure: GitlabFailure = failureOfStatus(status),
    /** Classe du refus d'une adresse de webhook ; renseignée seulement pour la création d'un webhook. */
    readonly hookRejection?: HookRejection,
  ) {
    super(`GitLab request failed (${failure}) on ${endpoint}`)
    this.name = 'GitlabRequestError'
  }
}

/** Une réponse de GitLab n'a pas la forme attendue : le message nomme le point d'accès et les champs, jamais une valeur. */
export class GitlabShapeError extends Error {
  constructor(
    readonly endpoint: string,
    readonly paths: readonly string[],
  ) {
    super(`Unexpected response from ${endpoint}: ${paths.join(', ') || 'body'}.`)
    this.name = 'GitlabShapeError'
  }
}
