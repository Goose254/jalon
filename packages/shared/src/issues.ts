/*
 * Vocabulaire des tickets partagé entre l'API et l'interface : catégories de statut, priorités, bornes des
 * champs et clé d'un ticket (`PROJ-123`).
 */

// -- Imports internes --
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
