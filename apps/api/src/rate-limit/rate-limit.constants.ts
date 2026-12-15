/** Fenêtre fixe commune aux limites par adresse et par compte. */
export const RATE_WINDOW_MS = 15 * 60 * 1000

/** Étape du mot de passe : tentatives par fenêtre, par adresse puis par compte. */
export const PASSWORD_PER_ADDRESS = 10
export const PASSWORD_PER_ACCOUNT = 5

/** Essais de second facteur (TOTP ou code de secours) par état en attente. */
export const SECOND_FACTOR_ATTEMPTS = 5

/** Routes d'invitation et d'enrôlement : requêtes par fenêtre et par adresse. */
export const INVITATION_PER_ADDRESS = 20

/** Routes de l'installation : requêtes par fenêtre et par adresse, jetons faux compris. */
export const SETUP_PER_ADDRESS = 60

/** Délai du verrou de compte : double à chaque échec, plafonné. */
export const BACKOFF_BASE_MS = 2000
export const BACKOFF_MAX_MS = 15 * 60 * 1000

/** Les échecs sont oubliés après un jour sans nouvel échec. */
export const FAILURE_MEMORY_MS = 24 * 60 * 60 * 1000

/** Départ et retour de la connexion par le fournisseur : requêtes par fenêtre et par adresse. */
export const OIDC_PER_ADDRESS = 20

/** Réception d'un webhook GitLab : livraisons acceptées par fenêtre et par lien. */
export const GITLAB_HOOK_PER_LINK = 600
export const GITLAB_HOOK_WINDOW_MS = 60 * 1000

/** Livraisons refusées (lien inconnu, secret faux) par fenêtre et par adresse. */
export const GITLAB_HOOK_REFUSED_PER_ADDRESS = 60

/** Réconciliation d'un lien : demandes par fenêtre et par lien. */
export const GITLAB_RECONCILE_PER_LINK = 3
export const GITLAB_RECONCILE_WINDOW_MS = 10 * 60 * 1000

/** API publique : requêtes par minute et par jeton, puis par adresse (une adresse peut porter plusieurs jetons). */
export const API_PER_TOKEN = 600
export const API_PER_ADDRESS = 1200
export const API_WINDOW_MS = 60 * 1000

/** API publique : authentifications refusées par fenêtre et par adresse ; au-delà, même un jeton valable est refusé. */
export const API_AUTH_FAILURES_PER_ADDRESS = 30

/** Requêtes d'un invité sur sa surface : par fenêtre et par compte. */
export const GUEST_REQUESTS_PER_ACCOUNT = 120
export const GUEST_REQUESTS_WINDOW_MS = 60 * 1000
