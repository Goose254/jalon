/*
 * Bornes d'un document riche : elles protègent le serveur (profondeur de récursion, mémoire, taille en base) et valent
 * pour toute entrée, quelle que soit sa source.
 */

/** Profondeur maximale d'imbrication, le document étant au niveau 0. */
export const DOCUMENT_MAX_DEPTH = 12

/** Nombre maximal de nœuds du document, racine et textes compris. */
export const DOCUMENT_MAX_NODES = 5_000

/** Taille maximale du document sérialisé en JSON, en caractères. */
export const DOCUMENT_MAX_SIZE = 60_000

/** Nombre maximal de marques sur un même texte. */
export const MARKS_MAX = 10

/** Longueur maximale de l'adresse d'un lien. */
export const HREF_MAX_LENGTH = 2_000

/** Seuls schémas acceptés pour un lien : tout autre (`javascript:`, `data:`, `file:`...) est refusé. */
export const LINK_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:']
