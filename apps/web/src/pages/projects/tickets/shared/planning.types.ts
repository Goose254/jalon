// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { IssueSprintRef, IssueVersionRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'

/** Points lus dans un champ de saisie */
export type PointsInput = {
  /** Faux quand le texte n'est pas un nombre de points */
  valid: boolean
  /** Points saisis ; nuls pour un champ vide ou un texte refusé */
  value: number | null
}

/** Choix de version ou de sprint d'un ticket */
export type PlanningChoices = {
  /** Options de la liste de versions, « aucune version » en tête */
  versions: SelectOption[]
  /** Options de la liste de sprints, « aucun sprint » en tête ; nulles quand le ticket n'a pas de sprint à choisir */
  sprints: SelectOption[] | null
}

/** Ce qu'il faut pour proposer les versions et les sprints d'un ticket */
export type PlanningChoicesInput = {
  project: Project
  /** Version actuelle du ticket, gardée dans la liste même publiée ou archivée */
  currentVersion: IssueVersionRef | null
  /** Sprint actuel du ticket, gardé dans la liste même clos */
  currentSprint: IssueSprintRef | null
  /** Détermine si la personne peut mettre un ticket dans un sprint */
  canSprint: boolean
  /** Un epic ne se met pas dans un sprint */
  isEpic: boolean
}

/** Propriétés des champs de planification du formulaire de création */
export type PlanningFormFieldsProps = {
  project: Project
  isEpic: boolean
  points: string
  fixVersionId: string
  sprintId: string
  error?: string
  onChange: (patch: { points?: string; fixVersionId?: string; sprintId?: string }) => void
}
