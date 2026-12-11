// -- Imports bibliothèques --
import type { EpicColor, IssueStatusCategory, SprintState, VersionState } from '@jalon/shared'

/** Une période de dates calendaires `AAAA-MM-JJ`, bornes comprises. */
export type CalendarRange = { from: string; to: string }

/** Un ticket du calendrier : de quoi le placer, l'afficher sur une ligne, l'ouvrir et changer son échéance. */
export type CalendarIssue = {
  id: string
  key: string
  number: number
  projectId: string
  title: string
  type: {
    id: string
    name: string
    icon: string
    color: string
    isEpic: boolean
    isSubtask: boolean
  }
  status: { id: string; name: string; category: IssueStatusCategory }
  /** Dates au format `AAAA-MM-JJ`. */
  dueDate: string | null
  startDate: string | null
  /** La couleur de l'epic : la sienne pour un epic, celle de son epic parent sinon. */
  epicColor: EpicColor | null
  /** Le compteur d'écritures, que la modification de l'échéance reprend. */
  version: number
  /** Vrai quand l'appelant peut modifier le ticket, donc changer son échéance. */
  editable: boolean
}

/** Un sprint daté qui chevauche la période. */
export type CalendarSprint = {
  id: string
  name: string
  state: SprintState
  startDate: string
  endDate: string
}

/** Une version dont la date de sortie tombe dans la période. */
export type CalendarVersion = {
  id: string
  name: string
  state: VersionState
  releaseDate: string
}

/** Une lecture bornée : les premiers tickets et combien la condition en compte. */
export type CalendarSlice = { total: number; issues: CalendarIssue[] }

/**
 * Le calendrier d'une période : les tickets dont l'échéance ou la période la touche (au plus `CALENDAR_ISSUE_MAX`), les
 * tickets non terminés sans échéance, les sprints et les versions datés dedans, et aujourd'hui dans le fuseau de
 * l'appelant.
 */
export type CalendarView = CalendarRange &
  CalendarSlice & {
    today: string
    undated: CalendarSlice
    sprints: CalendarSprint[]
    versions: CalendarVersion[]
  }
