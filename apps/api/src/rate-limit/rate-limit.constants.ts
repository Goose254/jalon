/** Fenêtre fixe commune aux limites par adresse et par compte. */
export const RATE_WINDOW_MS = 15 * 60 * 1000

/** Étape du mot de passe : tentatives par fenêtre, par adresse puis par compte. */
export const PASSWORD_PER_ADDRESS = 10
export const PASSWORD_PER_ACCOUNT = 5

/** Essais de second facteur (TOTP ou code de secours) par état en attente. */
export const SECOND_FACTOR_ATTEMPTS = 5

/** Routes d'invitation et d'enrôlement : requêtes par fenêtre et par adresse. */
export const INVITATION_PER_ADDRESS = 20

/** Délai du verrou de compte : double à chaque échec, plafonné. */
export const BACKOFF_BASE_MS = 2000
export const BACKOFF_MAX_MS = 15 * 60 * 1000

/** Les échecs sont oubliés après un jour sans nouvel échec. */
export const FAILURE_MEMORY_MS = 24 * 60 * 60 * 1000

/** Départ et retour de la connexion par le fournisseur : requêtes par fenêtre et par adresse. */
export const OIDC_PER_ADDRESS = 20
