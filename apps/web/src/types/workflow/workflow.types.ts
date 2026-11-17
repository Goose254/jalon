// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Type de ticket d'un projet ; `issueCount` dit combien de tickets le portent */
export type IssueType = {
  id: string
  name: string
  /** Jeton d'icône (`epic`, `bug`, ...) */
  icon: string
  /** Jeton de couleur (`blue`, `red`, ...) */
  color: string
  isEpic: boolean
  position: number
  issueCount: number
}

/** Statut d'un projet, rangé par position */
export type IssueStatus = {
  id: string
  name: string
  category: IssueStatusCategory
  position: number
  issueCount: number
}

/** Passage d'un statut à un autre ; `fromStatusId` nul veut dire depuis n'importe quel statut, `roleIds` vide veut dire toute personne pouvant déplacer des tickets */
export type Transition = {
  id: string
  name: string
  fromStatusId: string | null
  toStatusId: string
  roleIds: string[]
}

/** Types, statuts et transitions d'un projet */
export type Workflow = {
  types: IssueType[]
  statuses: IssueStatus[]
  transitions: Transition[]
}

/** Corps de création d'un statut */
export type NewStatusInput = {
  name: string
  category: IssueStatusCategory
  position?: number
}

/** Corps de modification d'un statut : seuls les champs changés */
export type StatusChange = {
  name?: string
  category?: IssueStatusCategory
  position?: number
}

/** Variables de la modification d'un statut */
export type UpdateStatusInput = {
  id: string
  change: StatusChange
}

/** Variables de la suppression d'un statut ; `moveTo` reçoit ses tickets */
export type DeleteStatusInput = {
  id: string
  moveTo?: string
}

/** Corps de création d'une transition */
export type NewTransitionInput = {
  name: string
  fromStatusId: string | null
  toStatusId: string
  roleIds: string[]
}

/** Corps de modification d'une transition : seuls les champs changés */
export type TransitionChange = Partial<NewTransitionInput>

/** Variables de la modification d'une transition */
export type UpdateTransitionInput = {
  id: string
  change: TransitionChange
}

/** Corps de création d'un type */
export type NewTypeInput = {
  name: string
  icon: string
  color: string
  isEpic: boolean
}

/** Corps de modification d'un type : seuls les champs changés */
export type TypeChange = Partial<NewTypeInput>

/** Variables de la modification d'un type */
export type UpdateTypeInput = {
  id: string
  change: TypeChange
}
