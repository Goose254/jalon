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

/** Attributs imposés à tout lien : le document ne les choisit pas, ils sont posés à la validation et au rendu. */
export const LINK_REL = 'noopener noreferrer nofollow'
export const LINK_TARGET = '_blank'

/** Bornes d'un document de page : plus larges que celles d'un ticket, pour les tableaux et les longs textes. */
export const PAGE_DOCUMENT_MAX_DEPTH = 20
export const PAGE_DOCUMENT_MAX_NODES = 50_000
export const PAGE_DOCUMENT_MAX_SIZE = 1_000_000

/** Dimensions maximales d'un tableau. */
export const TABLE_MAX_ROWS = 200
export const TABLE_MAX_COLUMNS = 30

/** Fusion de cellules : étendue maximale d'une cellule et largeur maximale d'une colonne, en pixels. */
export const CELL_SPAN_MAX = TABLE_MAX_COLUMNS
export const COLUMN_WIDTH_MAX = 5_000

/** Image : longueur maximale du texte alternatif et largeur maximale d'affichage, en pixels. */
export const IMAGE_ALT_MAX_LENGTH = 500
export const IMAGE_WIDTH_MAX = 10_000
