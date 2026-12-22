// -- Imports bibliothèques --
import type {
  EpicColor,
  IssuePriority,
  IssueStatusCategory,
  SprintState,
  VersionState,
} from '@jalon/shared'

// -- Imports internes --
import type { IssueCursor } from './issue-cursor.js'
import type { IssueFilter, IssueSort, SortOrder } from './issue-filter.js'
import type { JsonValue } from '../audit/audit.types.js'
import type { CustomWrite } from '../fields/custom-values.service.js'
import type { CustomFilter } from '../fields/field-filter.js'
import type { UserRef } from '../identity/user-ref.js'

export type JsonObject = { [key: string]: JsonValue }

export type { UserRef }

/** Un ticket tel que les routes le servent. */
export type IssueView = {
  id: string
  /** Clé lisible : `PROJ-123`. */
  key: string
  number: number
  projectId: string
  type: {
    id: string
    name: string
    icon: string
    color: string
    isEpic: boolean
    isSubtask: boolean
  }
  status: { id: string; name: string; category: IssueStatusCategory }
  priority: IssuePriority
  title: string
  description: JsonObject | null
  reporter: UserRef | null
  assignee: UserRef | null
  /** Le parent, avec sa couleur quand c'est un epic qui en porte une. */
  parent: {
    id: string
    key: string
    number: number
    title: string
    epicColor: EpicColor | null
  } | null
  /** Date au format `AAAA-MM-JJ`. */
  dueDate: string | null
  /** Début prévu, au même format ; l'échéance et le début bornent un epic sur la feuille de route. */
  startDate: string | null
  /** Clé de tri du ticket dans le projet : le backlog et chaque colonne du tableau suivent cet ordre. */
  rank: string
  /** Points d'histoire, de 0 à 999 avec une décimale au plus. */
  points: number | null
  /** Couleur de la pastille d'un epic ; toujours nulle pour un autre type. */
  epicColor: EpicColor | null
  sprint: { id: string; name: string; state: SprintState } | null
  /** Version corrigée : la version livrée qui contient le ticket (`version` est déjà le compteur d'écritures). */
  fixVersion: { id: string; name: string; state: VersionState } | null
  labels: string[]
  custom: JsonObject
  /** Incrémentée à chaque changement ; toute écriture sur le ticket la reprend. */
  version: number
  createdAt: Date
  updatedAt: Date
  /** Enfants du ticket, quelle que soit leur nature : les tickets d'un epic, les sous-tâches des autres. */
  childCount: number
  /** Sous-tâches du ticket, et parmi elles celles dont le statut est terminé. */
  subtaskCount: number
  subtaskDone: number
  commentCount: number
  attachmentCount: number
  /** Liens dont le ticket est une extrémité, quel que soit le sens. */
  linkCount: number
  watcherCount: number
  /** Vrai quand l'appelant observe le ticket. */
  watching: boolean
  /** Date d'archivage ; `null` pour un ticket actif. Un ticket archivé ne change plus avant d'être restauré. */
  archivedAt: Date | null
  /** Qui l'a archivé ; `null` pour l'archivage automatique. */
  archivedBy: UserRef | null
}

export type NewIssue = {
  /** Présente pour un ticket reçu par courriel ou créé par une récurrence : la ligne de création la porte. */
  origin?: RecordedOrigin
  typeId: string
  title: string
  description: JsonObject | null
  priority: IssuePriority
  assigneeId: string | null
  parentId: string | null
  dueDate: string | null
  startDate?: string | null
  points?: number | null
  epicColor?: EpicColor | null
  sprintId?: string | null
  fixVersionId?: string | null
  labels: string[]
  /** Valeurs rangées des champs personnalisés et leurs lignes d'historique. */
  custom?: CustomWrite
  /** Nul pour le ticket d'une récurrence, que personne n'a demandé. */
  reporterId: string | null
}

/** Champs scalaires d'un ticket que `PATCH` peut changer ; absent veut dire inchangé. */
export type IssueFields = {
  typeId?: string
  title?: string
  description?: JsonObject | null
  priority?: IssuePriority
  assigneeId?: string | null
  parentId?: string | null
  dueDate?: string | null
  startDate?: string | null
  points?: number | null
  epicColor?: EpicColor | null
  sprintId?: string | null
  fixVersionId?: string | null
}

/** La règle d'automatisation qui a fait un changement ou écrit un commentaire, nommée comme elle l'était alors. */
export type ChangeOrigin = { kind: 'rule'; rule: { id: string; name: string } }

/** Un ticket créé ou un commentaire écrit par courriel, par la personne qui l'a envoyé. */
export type MailOrigin = { kind: 'mail' }

/** La récurrence qui a créé un ticket, nommée comme elle l'était alors. */
export type RecurrenceOrigin = { kind: 'recurrence'; recurrence: { id: string; name: string } }

/** L'origine d'une ligne d'historique ou d'un commentaire, telle qu'elle s'écrit et se relit. */
export type RecordedOrigin = ChangeOrigin | MailOrigin | RecurrenceOrigin

/** Une ligne d'historique à écrire : le champ, sa valeur avant et sa valeur après. */
export type ChangeRow = { field: string; before: JsonValue; after: JsonValue }

/** Un changement de champ tel que l'historique le sert. */
export type IssueChangeView = {
  id: string
  field: string
  before: JsonValue
  after: JsonValue
  actor: UserRef | null
  /** Présente pour un changement fait par une règle ou une récurrence, ou reçu par courriel. */
  origin?: RecordedOrigin
  createdAt: Date
}

/** Une page demandée : le filtre validé, le tri, l'appelant (pour `me` et `watching`) et la position de départ. */
export type ListQuery = {
  filter: IssueFilter
  /** Filtres `cf.<clé>` validés : tous doivent tenir. */
  custom: CustomFilter[]
  userId: string
  sort: IssueSort
  order: SortOrder
  after?: IssueCursor
  limit: number
}

/** Un ticket d'une liste sous sa forme brève : de quoi l'afficher sur une ligne et l'ouvrir. */
export type IssuePreview = {
  id: string
  key: string
  number: number
  title: string
  projectId: string
  status: { id: string; name: string; category: IssueStatusCategory }
}

/** Refus de structure d'une écriture : un type ou un parent inconnu du projet, ou la règle d'un seul niveau. */
export type WriteRejection =
  | 'wip_limit_reached'
  | 'unknown_type'
  | 'unknown_parent'
  | 'invalid_parent'
  | 'epic_has_children'
  | 'subtask_needs_parent'
  | 'subtask_has_children'
  | 'has_subtasks'
  | 'unknown_field'
  | 'unknown_sprint'
  | 'unknown_version'
  | 'unknown_anchor'
  | 'sprints_disabled'
  | 'sprint_closed'
  | 'epic_in_sprint'
  | 'version_archived'
  | 'issue_archived'
  | 'not_epic'

export type CreateResult =
  { kind: 'created'; issue: IssueView } | { kind: 'rejected'; reason: WriteRejection }

export type WriteResult =
  | { kind: 'done'; issue: IssueView }
  | { kind: 'stale' | 'not_found' }
  | { kind: 'rejected'; reason: WriteRejection }
