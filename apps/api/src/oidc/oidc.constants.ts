/** Durée de vie d'une transaction de connexion, du départ vers le fournisseur au retour. */
export const OIDC_TRANSACTION_MS = 10 * 60 * 1000

/** Durée de conservation de la découverte et des clés du fournisseur avant une nouvelle lecture. */
export const OIDC_METADATA_MS = 60 * 60 * 1000

/** Délai maximal de chaque appel au fournisseur, en secondes. */
export const OIDC_TIMEOUT_SECONDS = 5

/** Portées demandées : l'identité et l'adresse, rien d'autre. */
export const OIDC_SCOPE = 'openid profile email'

/** Chemin de retour enregistré chez le fournisseur, ajouté à `APP_ORIGIN`. */
export const OIDC_CALLBACK_PATH = '/api/auth/oidc/callback'
