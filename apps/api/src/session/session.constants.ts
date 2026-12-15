/** Inactivité tolérée avant l'expiration d'une session. */
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000

/** Durée de vie maximale d'une session, activité ou non. */
export const SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000

/** Inactivité tolérée avant l'expiration de la session d'un invité. */
export const GUEST_SESSION_IDLE_MS = 30 * 60 * 1000

/** Durée de vie maximale de la session d'un invité. */
export const GUEST_SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000

/** Durée de validité d'une authentification récente auprès du fournisseur, avant un changement sensible du compte. */
export const RECENT_AUTH_MS = 5 * 60 * 1000
