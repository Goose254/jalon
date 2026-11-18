/** Règles de nouvel essai d'une livraison : délais croissants, plafond de tentatives et lecture de `Retry-After`. */

export const MAX_ATTEMPTS = 8
const BASE_BACKOFF_MS = 60_000
const MAX_BACKOFF_MS = 2 * 60 * 60_000
/** Borne de `Retry-After` : un récepteur ne repousse pas une livraison de plus d'une heure. */
const MAX_RETRY_AFTER_MS = 60 * 60_000

/** Délai avant le prochain essai après le `attempts`-ième échec : il double à chaque fois, plafonné. */
export const backoffMs = (attempts: number): number =>
  Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS)

/** `Retry-After` en millisecondes (secondes entières ou date HTTP), borné ; `null` quand il est absent ou illisible. */
export const retryAfterMs = (value: string | null, now: Date): number | null => {
  if (value === null) {
    return null
  }
  const text = value.trim()
  const ms = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now.getTime()
  if (Number.isNaN(ms)) {
    return null
  }

  return Math.min(Math.max(ms, 0), MAX_RETRY_AFTER_MS)
}

/** Délai avant le prochain essai : le plus long du délai croissant et de `Retry-After`. */
export const retryDelayMs = (attempts: number, retryAfter: string | null, now: Date): number =>
  Math.max(backoffMs(attempts), retryAfterMs(retryAfter, now) ?? 0)

/** Vrai pour une réponse qui invite à réessayer : délai d'attente, trop de requêtes, erreur du serveur. */
export const isRetryableStatus = (status: number): boolean =>
  status === 408 || status === 429 || status >= 500
