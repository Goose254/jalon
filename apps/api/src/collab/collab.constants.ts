/** Durée de validité d'un billet de connexion, en secondes. */
export const TICKET_TTL_SECONDS = 60

/** Préfixe des clés Valkey des billets : seule l'empreinte du billet y figure. */
export const TICKET_KEY_PREFIX = 'jalon:collab:ticket:'

/** Fenêtre des limites d'ouverture de connexion et de délivrance de billets. */
export const COLLAB_RATE_WINDOW_MS = 60 * 1000

/** Billets délivrés par minute et par compte. */
export const TICKETS_PER_USER = 120

/** Période de la réévaluation de toutes les connexions ouvertes, qui rattrape une annonce perdue ou une session expirée. */
export const SWEEP_INTERVAL_MS = 10 * 1000

/** Regroupe les annonces de révocation qui arrivent ensemble en une seule réévaluation. */
export const REEVALUATE_DELAY_MS = 50

/** Cadence des pings sur chaque socket : la réponse garde la connexion vivante côté serveur. */
export const PING_INTERVAL_MS = 10 * 1000

/** Délai sans message avant qu'une connexion non authentifiée, ou muette, soit fermée. */
export const CONNECTION_TIMEOUT_MS = 30 * 1000

/** Identifiants de présence qu'une connexion peut posséder : le sien, plus un de marge. */
export const AWARENESS_IDS_PER_CONNECTION = 2

/** Taille maximale de la position du curseur dans la présence, en caractères sérialisés. */
export const CURSOR_MAX_LENGTH = 2000

/** Temps laissé à l'enregistrement des pages ouvertes à l'arrêt, puis aux sockets pour se fermer. */
export const SHUTDOWN_STORE_TIMEOUT_MS = 15 * 1000
export const SHUTDOWN_SOCKET_GRACE_MS = 2 * 1000

/** Marge, en octets, que la taille d'un message ajoute à celle de la mise à jour qu'il porte (nom de la page, en-têtes). */
export const MESSAGE_OVERHEAD_BYTES = 1024
