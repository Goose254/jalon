// -- Imports bibliothèques --
import type { IssuePriority, IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { IssueCursor } from './issue-cursor.js'
import type { IssueFilter, IssueSort, SortOrder } from './issue-filter.js'
import type { JsonValue } from '../audit/audit.types.js'
import type { CustomWrite } from '../fields/custom-values.service.js'
import type { CustomFilter } from '../fields/field-filter.js'

export type JsonObject = { [key: string]: JsonValue }

export type UserRef = { id: string; displayName: string }

/** Un ticket tel que les routes le servent. */
export type IssueView = {
  id: string
  /** Clé lisible : `PROJ-123`. */
  key: string
  number: number
  projectId: string
  type: { id: string; name: string; icon: string; color: string; isEpic: boolean }
  status: { id: string; name: string; category: IssueStatusCategory }
  priority: IssuePriority
  title: string
  description: JsonObject | null
  reporter: UserRef | null
  assignee: UserRef | null
  parent: { id: string; key: string; number: number; title: string } | null
  /** Date au format `AAAA-MM-JJ`. */
  dueDate: string | null
  labels: string[]
  custom: JsonObject
  /** Incrémentée à chaque changement ; toute écriture sur le ticket la reprend. */
  version: number
  createdAt: Date
  updatedAt: Date
  childCount: number
  commentCount: number
  attachmentCount: number
  /** Liens dont le ticket est une extrémité, quel que soit le sens. */
  linkCount: number
  watcherCount: number
  /** Vrai quand l'appelant observe le ticket. */
  watching: boolean
}

export type NewIssue = {
  typeId: string
  title: string
  description: JsonObject | null
  priority: IssuePriority
  assigneeId: string | null
  parentId: string | null
  dueDate: string | null
  labels: string[]
  /** Valeurs rangées des champs personnalisés et leurs lignes d'historique. */
  custom?: CustomWrite
  reporterId: string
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
}

/** Une ligne d'historique à écrire : le champ, sa valeur avant et sa valeur après. */
export type ChangeRow = { field: string; before: JsonValue; after: JsonValue }

/** Un changement de champ tel que l'historique le sert. */
export type IssueChangeView = {
  id: string
  field: string
  before: JsonValue
  after: JsonValue
  actor: UserRef | null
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

/** Refus de structure d'une écriture : un type ou un parent inconnu du projet, ou la règle d'un seul niveau. */
export type WriteRejection =
  'unknown_type' | 'unknown_parent' | 'invalid_parent' | 'epic_has_children' | 'unknown_field'

export type CreateResult =
  { kind: 'created'; issue: IssueView } | { kind: 'rejected'; reason: WriteRejection }

export type WriteResult =
  | { kind: 'done'; issue: IssueView }
  | { kind: 'stale' | 'not_found' }
  | { kind: 'rejected'; reason: WriteRejection }
