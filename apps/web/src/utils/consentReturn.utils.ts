/*
 * Retour vers l'écran de consentement après la connexion. Seul l'identifiant d'une demande d'autorisation est gardé,
 * dans le stockage de l'onglet, et il doit avoir la forme exacte d'un identifiant : la destination est toujours l'écran
 * de consentement, jamais une adresse fournie par une page ou par un lien, si bien qu'aucune redirection ouverte n'est
 * possible.
 */

/** Chemin de l'écran de consentement d'un assistant. */
const CONSENT_PATH: string = '/assistant/autoriser'

const STORAGE_KEY: string = 'jalon.consentReturn'

/** Forme d'un identifiant de demande : 43 caractères base64url. */
const REQUEST_ID_PATTERN: RegExp = /^[A-Za-z0-9_-]{43}$/

/** Vrai quand la valeur a la forme d'un identifiant de demande. */
export const isRequestId = (value: string | null): value is string =>
  value !== null && REQUEST_ID_PATTERN.test(value)

/** L'adresse de l'écran de consentement pour une demande. */
export const consentPath = (requestId: string): string =>
  `${CONSENT_PATH}?demande=${encodeURIComponent(requestId)}`

/** Retient la demande à reprendre après la connexion ; une valeur mal formée est ignorée. */
export const rememberConsent = (requestId: string): void => {
  if (!isRequestId(requestId)) {
    return
  }
  try {
    window.sessionStorage.setItem(STORAGE_KEY, requestId)
  } catch {
    // Stockage indisponible : la personne reprendra la connexion depuis son assistant.
  }
}

/** L'adresse de l'écran de consentement à reprendre, une seule fois ; null quand aucune demande n'est retenue. */
export const takeConsentReturn = (): string | null => {
  try {
    const value: string | null = window.sessionStorage.getItem(STORAGE_KEY)
    window.sessionStorage.removeItem(STORAGE_KEY)

    return isRequestId(value) ? consentPath(value) : null
  } catch {
    return null
  }
}

/** Oublie la demande retenue : une sortie ne laisse rien à reprendre à la personne qui se connecte ensuite. */
export const forgetConsentReturn = (): void => {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Stockage indisponible : rien n'a pu y être retenu.
  }
}
