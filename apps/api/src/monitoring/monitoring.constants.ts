/** Délai accordé à chaque vérification, toutes lancées ensemble : la réponse ne dépasse pas ce délai. */
export const CHECK_TIMEOUT_MS = 2000

/** Requêtes par minute et par adresse. */
export const MONITORING_PER_ADDRESS = 60
export const MONITORING_WINDOW_MS = 60 * 1000

/** Événements ou livraisons abandonnés au-delà desquels la file est signalée. */
export const DEAD_WARN_ABOVE = 50

/** Éléments en attente depuis trop longtemps : un traitement qui ne tourne plus. */
export const STUCK_PENDING_AFTER_MS = 15 * 60_000
export const STUCK_PROCESSING_AFTER_MS = 30 * 60_000
export const STUCK_FAIL_ABOVE = 10

/** Espace libre sous lequel le stockage des pièces jointes est signalé. */
export const STORAGE_MIN_FREE_BYTES = 1024 * 1024 * 1024
