// -- Imports bibliothèques --
import type {
  BulkOutcomeStatus,
  IssuePriority,
  IssueExportFormat,
  IssueStatusCategory,
} from '@jalon/shared'

// -- Imports internes --
import type { Issue, IssueFilters } from '@/types/issues/issues.types'

/** Ce que la copie reprend en plus de la description, des champs et de la priorité */
export type CopyOptions = {
  labels: boolean
  assignee: boolean
  epic: boolean
  sprint: boolean
  version: boolean
  points: boolean
  subtasks: boolean
  links: boolean
  attachments: boolean
  watchers: boolean
}

/** Corps de la copie d'un ticket */
export type CloneInput = {
  title: string
  copy: Partial<CopyOptions>
}

/** Réponse de la copie : le ticket créé, ce qui a été repris et ce qui ne l'a pas pu */
export type CloneResult = {
  issue: Issue
  copied: { subtasks: number; links: number; attachments: number; watchers: number }
  skipped: { subtasks: number; links: number; attachments: number }
}

type Named = { id: string; name: string }

/** Un type du projet d'origine et celui qui le reçoit ; `to` est nul tant qu'il n'est pas choisi */
export type TypeMapping = {
  from: Named & { isEpic: boolean; isSubtask: boolean }
  to: Named | null
  auto: boolean
  candidates: Named[]
}

export type StatusMapping = {
  from: Named & { category: IssueStatusCategory }
  to: Named | null
  auto: boolean
  candidates: (Named & { category: IssueStatusCategory })[]
}

/** Valeur d'un champ personnalisé que le projet de destination ne peut pas porter */
export type DroppedValue = { key: string; name: string; value: string }

/** Ce que devient un ticket du déplacement */
export type MovedTicket = {
  id: string
  key: string
  title: string
  kind: 'ticket' | 'subtask'
  dropped: DroppedValue[]
  missingRequired: string[]
}

/** Correspondance d'un déplacement, telle que l'aperçu la rend */
export type MovePlan = {
  target: { id: string; key: string; name: string }
  types: TypeMapping[]
  statuses: StatusMapping[]
  tickets: MovedTicket[]
  cleared: {
    sprint: string | null
    fixVersion: string | null
    epic: string | null
    detachedChildren: number
  }
  unmapped: boolean
}

/** Choix de la personne pour un déplacement : projet de destination et correspondances */
export type MoveChoice = {
  targetProjectId: string
  typeMap: Record<string, string>
  statusMap: Record<string, string>
}

/** Corps du déplacement */
export type MoveInput = MoveChoice & { version: number; confirmDrops: boolean }

/** Réponse du déplacement */
export type MoveResult = { issue: Issue; subtasks: Issue[]; plan: MovePlan }

/** Action d'une modification en lot */
export type BulkActionInput =
  | { kind: 'status'; statusId: string; confirmSubtasks?: boolean }
  | { kind: 'assignee'; assigneeId: string | null }
  | { kind: 'labels'; add: string[]; remove: string[] }
  | { kind: 'priority'; priority: IssuePriority }
  | { kind: 'sprint'; sprintId: string | null }
  | { kind: 'version'; versionId: string | null }
  | { kind: 'epic'; epicId: string | null }
  | { kind: 'delete' }
  | { kind: 'archive' }
  | { kind: 'restore' }
  | { kind: 'watch' }
  | { kind: 'unwatch' }

/** Corps d'une action en lot : des identifiants et leurs versions lues */
export type BulkInput = {
  ids: string[]
  versions: Record<string, number>
  action: BulkActionInput
  dryRun?: boolean
}

/** Issue d'un ticket dans une action en lot */
export type BulkOutcome = {
  id: string
  key: string | null
  title: string | null
  status: BulkOutcomeStatus
  reason: string | null
}

/** Réponse d'une action en lot, ou somme de plusieurs */
export type BulkResult = {
  results: BulkOutcome[]
  summary: { done: number; skipped: number; failed: number }
}

/** Archivage des tickets terminés depuis longtemps : une colonne (ou toutes) et, au besoin, un nombre de jours */
export type ArchiveDoneInput = {
  statusId?: string
  days?: number
}

/** Demande d'export de la liste : les filtres posés et le format */
export type ExportRequest = {
  projectId: string
  filters: IssueFilters
  format: IssueExportFormat
}

/** Refus 409 `subtasks_not_done` : ce qu'il faut pour demander la confirmation */
export type SubtasksRefusal = {
  openSubtasks: number
  /** Vrai quand le workflow permet de faire passer chaque sous-tâche au même statut */
  cascade: boolean
  target: { id: string; name: string }
}
