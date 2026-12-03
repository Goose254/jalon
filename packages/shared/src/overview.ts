/*
 * Vocabulaire de l'accueil, du flux d'activité et des rapports partagé entre l'API et l'interface : genres
 * d'événements, mesures des rapports, bornes des limites d'en-cours et des listes de consultations récentes.
 */

/** Genres d'événements du flux d'activité d'un projet. */
export const ACTIVITY_KINDS = [
  'issue_created',
  'status_changed',
  'assigned',
  'comment_added',
  'version_released',
  'sprint_started',
  'sprint_completed',
  'page_created',
  'page_updated',
] as const

export type ActivityKind = (typeof ACTIVITY_KINDS)[number]

/** Lignes d'une page du flux d'activité : par défaut et au plus. */
export const ACTIVITY_PAGE_DEFAULT = 30
export const ACTIVITY_PAGE_MAX = 100

/** Mesure d'un rapport d'avancement : les points d'histoire, ou le nombre de tickets. */
export const REPORT_METRICS = ['points', 'issues'] as const

export type ReportMetric = (typeof REPORT_METRICS)[number]

/** Regroupement du flux cumulé : par catégorie de statut, ou par statut. */
export const FLOW_GROUPS = ['category', 'status'] as const

export type FlowGroup = (typeof FLOW_GROUPS)[number]

/** Plus longue période, en jours, d'un rapport par jour. */
export const REPORT_MAX_DAYS = 366

/** Sprints clos au plus dans le rapport de vélocité, et nombre servi par défaut. */
export const VELOCITY_SPRINTS_MAX = 20
export const VELOCITY_SPRINTS_DEFAULT = 8

/** Limite d'en-cours d'une colonne : de 1 à cette valeur. */
export const WIP_LIMIT_MAX = 999

/** Genres de cibles d'une consultation récente. */
export const RECENT_KINDS = ['issue', 'page'] as const

export type RecentKind = (typeof RECENT_KINDS)[number]
