/**
 * Une requête à Jira (ou à Confluence, `service`) a échoué ; le message ne porte que la méthode, le chemin et le code,
 * jamais la réponse.
 */
export class JiraRequestError extends Error {
  constructor(
    readonly status: number,
    readonly endpoint: string,
    reason?: string,
    service = 'Jira',
  ) {
    super(
      `${service} request failed (${reason ?? `HTTP ${status}`}) on ${endpoint}${
        status === 401 || status === 403 ? '. Check the email, the token and the permissions.' : ''
      }`,
    )
    this.name = 'JiraRequestError'
  }
}

/** Une réponse de Jira n'a pas la forme attendue : le message nomme le point d'accès et le champ, jamais une valeur. */
export class JiraShapeError extends Error {
  constructor(
    readonly endpoint: string,
    detail: string,
  ) {
    super(`Unexpected response from ${endpoint}: ${detail}.`)
    this.name = 'JiraShapeError'
  }
}

/** Un refus dont le message est sûr à afficher : il ne reprend aucun contenu (fichier de correspondance, options). */
export class ImportRefusal extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportRefusal'
  }
}

/** Le message d'une erreur quand il est sûr à afficher, sinon seulement son nom. */
export const safeMessage = (error: unknown): string =>
  error instanceof ImportRefusal ||
  error instanceof JiraRequestError ||
  error instanceof JiraShapeError
    ? error.message
    : `unexpected error (${error instanceof Error ? error.name : 'unknown'})`
