// -- Imports bibliothèques --
import type { IssuePriority, SprintState } from '@jalon/shared'

// -- Imports internes --
import type {
  IssueParentRef,
  IssueStatusRef,
  IssueTypeRef,
  UserRef,
} from '@/types/issues/issues.types'

/** Sprint d'un ticket */
export type SprintRef = {
  id: string
  name: string
  state: SprintState
}

/** Ticket tel que le tableau et le backlog le servent : ce qu'une carte ou une ligne affiche */
export type PlanningIssue = {
  id: string
  /** Clé lisible, par exemple `ABC-12` */
  key: string
  number: number
  projectId: string
  type: IssueTypeRef
  status: IssueStatusRef
  priority: IssuePriority
  title: string
  assignee: UserRef | null
  /** Epic parent */
  parent: IssueParentRef | null
  labels: string[]
  /** Incrémentée à chaque changement ; tout déplacement la reprend */
  version: number
  /** Rang dans le projet ; sert à l'ordre, jamais affiché */
  rank: string
  /** Points d'histoire ; nul quand le ticket n'est pas estimé */
  points: number | null
  sprint: SprintRef | null
  /** Sous-tâches du ticket, et parmi elles celles dont le statut est terminé */
  subtaskCount: number
  subtaskDone: number
}

/** Place d'un ticket classé : avant ou après un autre ticket, ou tout en haut ou tout en bas */
export type RankPlacement = { before: string } | { after: string } | { at: 'top' | 'bottom' }

/** Corps de la requête qui classe un ticket */
export type RankInput = {
  issueId: string
  version: number
  placement: RankPlacement
}
