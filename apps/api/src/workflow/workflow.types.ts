// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Un type de ticket ; `issueCount` dit combien de tickets le portent. */
export type IssueTypeView = {
  id: string
  name: string
  icon: string
  color: string
  isEpic: boolean
  position: number
  issueCount: number
}

export type IssueStatusView = {
  id: string
  name: string
  category: IssueStatusCategory
  position: number
  issueCount: number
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
}
