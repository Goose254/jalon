// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { StoredFile } from '../../attachments/attachment-storage.js'
import type { FieldKind } from '../../fields/fields.types.js'

export type ImportComment = {
  jiraId: string
  authorId: string | null
  body: Document
  createdAt: Date
  editedAt: Date | null
}

export type ImportAttachment = {
  jiraId: string
  fileName: string
  size: number
  createdAt: Date
  uploaderId: string | null
  contentUrl: string
  /** Posé après le téléchargement, à l'application seulement. */
  stored?: StoredFile & { contentType: string }
}

export type ImportLink = {
  jiraId: string
  type: 'blocks' | 'relates' | 'duplicates'
  sourceKey: string
  targetKey: string
}

/** Une ligne d'historique avant résolution des références : les statuts, types et parents ne portent que leur nom. */
export type ChangeDraft = {
  at: Date
  actorId: string | null
  field: string
  before: unknown
  after: unknown
}

/** Valeur d'un champ personnalisé reconnu, avant qu'un choix soit résolu en identifiant d'option. */
export type CustomValue = string | number | string[]

export type ImportIssue = {
  jiraId: string
  key: string
  number: number
  title: string
  description: Document | null
  typeName: string
  /** Vrai quand le type peut avoir des enfants (niveau de hiérarchie 1 ou plus dans Jira). */
  parentCapable: boolean
  /** Vrai quand le type est une sous-tâche de Jira : son parent est un ticket ordinaire du projet. */
  subtask: boolean
  statusName: string
  statusCategory: IssueStatusCategory
  priorityName: string | null
  reporterId: string | null
  assigneeId: string | null
  createdAt: Date
  updatedAt: Date
  dueDate: string | null
  labels: string[]
  parentKey: string | null
  /** Valeurs des champs reconnus, par identifiant de champ Jira. */
  custom: Record<string, CustomValue>
  /** Champs personnalisés qui portent une valeur sans équivalent dans Jalon, par identifiant Jira. */
  otherFields: string[]
  /** Valeur du champ de rang de Jira (LexoRank), dont l'ordre est celui du backlog. */
  rank: string | null
  comments: ImportComment[]
  changes: ChangeDraft[]
  attachments: ImportAttachment[]
  links: ImportLink[]
  watcherIds: string[]
}

export type PlannedField = {
  jiraId: string
  name: string
  kind: FieldKind | null
  /** Pourquoi le champ n'est pas créé, quand `kind` est nul. */
  reason: string | null
  /** Tickets qui portent une valeur. */
  used: number
  options: string[]
}

export type TargetType = { id: string | null; name: string; isEpic: boolean; isSubtask: boolean }

export type TargetStatus = { id: string | null; name: string; category: IssueStatusCategory }

/** Ce que Jalon sait déjà d'un projet qui porte la clé importée. */
export type ExistingProject = {
  id: string
  /** Vrai quand le projet vient de cette source (une ligne de référence le dit). */
  fromThisSource: boolean
  types: TargetType[]
  statuses: TargetStatus[]
  /** Tickets du projet : numéro vers identifiant. */
  numbers: Map<number, string>
  /** Entités déjà importées : identifiant Jira vers identifiant Jalon. */
  imported: {
    issue: Map<string, string>
    comment: Set<string>
    attachment: Set<string>
    link: Set<string>
  }
  /** Champs actifs du projet. */
  activeFields: number
}

export type MatchRule = 'exact name' | 'normalised name' | 'alias'

export type PlannedType = {
  jiraName: string
  target: string
  create: boolean
  /** Règle d'appariement : nom exact, nom normalisé, alias ; nul quand le type est créé. */
  rule: MatchRule | null
  isEpic: boolean
  /** Vrai quand le type reçoit des sous-tâches : chacune garde son parent. */
  isSubtask: boolean
  count: number
}

export type PlannedStatus = {
  jiraName: string
  target: string
  create: boolean
  rule: MatchRule | null
  category: IssueStatusCategory
  count: number
}

export type PlannedIssue = { issue: ImportIssue; existingId: string | null }

export type ProjectPlan = {
  jiraId: string
  key: string
  name: string
  description: string
  leadId: string | null
  existing: ExistingProject | null
  blockers: string[]
  types: PlannedType[]
  statuses: PlannedStatus[]
  priorities: { jira: string; jalon: string; count: number }[]
  fields: PlannedField[]
  issues: PlannedIssue[]
  counts: {
    issues: number
    alreadyImported: number
    comments: number
    attachments: number
    attachmentBytes: number
    attachmentsSkipped: number
    links: number
    linksOutside: number
    epics: number
    history: number
  }
}
