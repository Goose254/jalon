/** Nombre de jours avant l'expiration à partir duquel le jeton est signalé. */
export const EXPIRY_WARNING_DAYS: number = 30

const DAY_MS: number = 24 * 60 * 60 * 1000

/** État d'un jeton selon sa date d'expiration : sans date connue, valable, bientôt expiré ou expiré. */
export type ExpiryState = 'unknown' | 'valid' | 'soon' | 'expired'

/** Jours entiers restants avant l'expiration ; négatif quand la date est passée. */
export const daysUntil = (iso: string, now: Date = new Date()): number =>
  Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY_MS)

/** État d'expiration d'un jeton : le signal part trente jours avant la date et reste une fois dépassée. */
export const expiryState = (iso: string | null, now: Date = new Date()): ExpiryState => {
  if (iso === null) {
    return 'unknown'
  }
  if (new Date(iso).getTime() <= now.getTime()) {
    return 'expired'
  }

  return daysUntil(iso, now) <= EXPIRY_WARNING_DAYS ? 'soon' : 'valid'
}
