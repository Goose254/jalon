// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Un type de ticket ; `issueCount` dit combien de tickets le portent. */
export type IssueTypeView = {
  id: string
  name: string
  icon: string
  color: string
  isEpic: boolean
  /** Un ticket de ce type est une sous-tâche : il a un parent et aucun enfant. */
  isSubtask: boolean
  position: number
  issueCount: number
}

export type IssueStatusView = {
  id: string
  name: string
  category: IssueStatusCategory
  position: number
  issueCount: number
  /** Nombre maximal de tickets en cours dans la colonne du tableau ; `null` sans limite. */
  wipLimit: number | null
}

/** Un passage : `fromStatusId` nul veut dire depuis n'importe quel statut, `roleIds` vide veut dire tout détenteur de `issue.transition`. */
export type TransitionView = {
  id: string
  name: string
  fromStatusId: string | null
  toStatusId: string
  roleIds: string[]
}

export type WorkflowView = {
  types: IssueTypeView[]
  statuses: IssueStatusView[]
  transitions: TransitionView[]
  /** Vrai quand une limite d'en-cours atteinte refuse le déplacement d'un ticket dans la colonne. */
  wipLimitsBlocking: boolean
  /** Jours après lesquels un ticket terminé s'archive seul ; `null` quand le projet n'archive pas seul. */
  autoArchiveDays: number | null
}
