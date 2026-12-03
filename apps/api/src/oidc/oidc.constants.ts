/** Durée de vie d'une transaction de connexion, du départ vers le fournisseur au retour. */
export const OIDC_TRANSACTION_MS = 10 * 60 * 1000

/** Âge maximal demandé au fournisseur pour une nouvelle authentification (`max_age`), en secondes. */
export const OIDC_REAUTH_MAX_AGE_SECONDS = 120

/** Écart d'horloge toléré entre le fournisseur et ce serveur pour l'instant d'authentification, en secondes. */
export const OIDC_AUTH_TIME_SKEW_SECONDS = 30

/** Durée de conservation de la découverte et des clés du fournisseur avant une nouvelle lecture. */
export const OIDC_METADATA_MS = 60 * 60 * 1000

/** Délai maximal de chaque appel au fournisseur, en secondes. */
export const OIDC_TIMEOUT_SECONDS = 5

/** Portées demandées : l'identité et l'adresse, rien d'autre. */
export const OIDC_SCOPE = 'openid profile email'

/** Chemin de retour enregistré chez le fournisseur, ajouté à `APP_ORIGIN`. */
export const OIDC_CALLBACK_PATH = '/api/auth/oidc/callback'
