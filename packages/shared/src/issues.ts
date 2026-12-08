/*
 * Vocabulaire des tickets partagé entre l'API et l'interface : catégories de statut, priorités, bornes des
 * champs et clé d'un ticket (`PROJ-123`).
 */

// -- Imports internes --
import { TONE_COLORS } from './colors.js'
import { PROJECT_KEY_PATTERN } from './projects.js'

/** Catégories d'un statut : elles regroupent les statuts pour les tableaux et les filtres. */
export const ISSUE_STATUS_CATEGORIES = ['todo', 'in_progress', 'done'] as const

export type IssueStatusCategory = (typeof ISSUE_STATUS_CATEGORIES)[number]

/** Priorités, de la plus basse à la plus haute. */
export const ISSUE_PRIORITIES = ['lowest', 'low', 'medium', 'high', 'highest'] as const

export type IssuePriority = (typeof ISSUE_PRIORITIES)[number]

export const ISSUE_TITLE_MAX = 255
export const ISSUE_LABEL_MAX_LENGTH = 50
export const ISSUE_LABELS_MAX = 20
/** Taille maximale du document de description, une fois sérialisé. */
export const ISSUE_DESCRIPTION_MAX_SIZE = 60_000

const ISSUE_KEY_PATTERN = new RegExp(
  `^(${PROJECT_KEY_PATTERN.source.slice(1, -1)})-([1-9][0-9]{0,8})$`,
)

/** Clé d'un ticket : `PROJ-123` devient la clé du projet et le numéro ; `null` pour toute autre forme. */
export const parseIssueKey = (value: unknown): { projectKey: string; number: number } | null => {
  if (typeof value !== 'string') {
    return null
  }
  const match = ISSUE_KEY_PATTERN.exec(value)

  return match === null ? null : { projectKey: match[1] as string, number: Number(match[2]) }
}

/** Valeurs de l'archivage automatique, en jours ; `null` ne l'active pas. */
export const AUTO_ARCHIVE_DAYS = [7, 14, 30, 90] as const

/** Jours que la colonne terminée du tableau montre quand le projet n'archive pas seul. */
export const DONE_WINDOW_DEFAULT_DAYS = 14

/** Ce que le filtre `archived` d'une liste de tickets retient : les actifs, les archivés seuls ou tous. */
export const ISSUE_ARCHIVED_FILTERS = ['exclude', 'only', 'all'] as const

export type IssueArchivedFilter = (typeof ISSUE_ARCHIVED_FILTERS)[number]

/** Ce que la saisie `104`, `#104`, `BSN104`, `bsn 104` ou `BSN-104` désigne : un numéro, avec la clé du projet si elle est donnée. */
export type TicketReference = { projectKey: string | null; number: number }

const NUMBER_ONLY = /^#?([1-9][0-9]{0,8})$/
const KEYED = /^([A-Za-z][A-Za-z0-9]*?)(?:[\s-]*#?\s*)([1-9][0-9]{0,8})$/

/**
 * La référence de ticket qu'une saisie désigne, ou `null` quand c'est du texte. Un numéro seul vaut dans tous les projets ;
 * avec une clé (casse libre, séparée par un espace, un tiret, un dièse ou rien) il vaut dans le projet de cette clé.
 */
export const parseTicketReference = (value: string): TicketReference | null => {
  const text = value.trim()
  const bare = NUMBER_ONLY.exec(text)
  if (bare !== null) {
    return { projectKey: null, number: Number(bare[1]) }
  }
  const keyed = KEYED.exec(text)
  if (keyed === null || !PROJECT_KEY_PATTERN.test((keyed[1] as string).toUpperCase())) {
    return null
  }

  return { projectKey: (keyed[1] as string).toUpperCase(), number: Number(keyed[2]) }
}

/** Écrit la clé d'un ticket. */
export const formatIssueKey = (projectKey: string, number: number): string =>
  `${projectKey}-${number}`

/** Tickets qu'une action en lot traite au plus par appel. */
export const ISSUE_BULK_MAX = 200

/** Issues d'un ticket dans une action en lot. */
export const BULK_OUTCOME_STATUSES = ['done', 'skipped', 'failed'] as const

export type BulkOutcomeStatus = (typeof BULK_OUTCOME_STATUSES)[number]

/** Actions d'une modification en lot. */
export const BULK_ACTIONS = [
  'status',
  'assignee',
  'labels',
  'priority',
  'sprint',
  'version',
  'epic',
  'delete',
  'archive',
  'restore',
  'watch',
  'unwatch',
] as const

export type BulkAction = (typeof BULK_ACTIONS)[number]

/** Formats d'export d'une liste de tickets. */
export const ISSUE_EXPORT_FORMATS = ['csv', 'json'] as const

export type IssueExportFormat = (typeof ISSUE_EXPORT_FORMATS)[number]

/** Tickets qu'un export contient au plus ; au-delà, l'export est refusé. */
export const ISSUE_EXPORT_MAX = 10_000

/** Colonnes fixes d'un export CSV, dans l'ordre ; les champs personnalisés du projet suivent. */
export const ISSUE_EXPORT_COLUMNS = [
  'key',
  'parent',
  'type',
  'status',
  'status_category',
  'priority',
  'title',
  'description',
  'reporter',
  'assignee',
  'labels',
  'sprint',
  'version',
  'points',
  'start_date',
  'due_date',
  'created_at',
  'updated_at',
] as const

/**
 * Neutralise une cellule contre l'injection de formule d'un tableur : une valeur qui commence par `=`, `+`, `-`, `@`,
 * une tabulation ou un retour chariot reçoit une apostrophe en tête.
 */
export const neutralizeCell = (value: string): string =>
  /^[=+\-@\t\r]/.test(value) ? `'${value}` : value

/**
 * Couleurs d'un epic : la palette commune, puis des teintes propres aux epics. Les noms déjà enregistrés gardent leur
 * place en tête ; une couleur nouvelle s'ajoute à la fin. Un epic sans couleur garde la pastille neutre.
 */
export const EPIC_COLORS = [
  ...TONE_COLORS,
  'orange',
  'olive',
  'teal',
  'sky',
  'violet',
  'magenta',
] as const

export type EpicColor = (typeof EPIC_COLORS)[number]

export const isEpicColor = (value: unknown): value is EpicColor =>
  typeof value === 'string' && (EPIC_COLORS as readonly string[]).includes(value)
