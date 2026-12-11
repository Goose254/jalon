// -- Imports bibliothèques --
import type { TimeReportGroup } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'

/** Qui lit le temps : ses propres saisies seulement, ou celles de tous quand il tient `project.time.report`. */
export type TimeViewer = { userId: string; seesAll: boolean }

/** Le ticket tel que le suivi du temps le lit : de quoi décider des droits et refuser un projet sans suivi. */
export type TimeTicket = {
  id: string
  reporterId: string | null
  assigneeId: string | null
  archived: boolean
  estimateMinutes: number | null
  enabled: boolean
}

/** Une saisie telle que l'API la sert ; `editable` dit si l'appelant peut la modifier et la supprimer. */
export type WorkLogView = {
  id: string
  author: UserRef | null
  /** Jour travaillé, `AAAA-MM-JJ`. */
  workedOn: string
  minutes: number
  note: string
  createdAt: Date
  updatedAt: Date
  editable: boolean
}

/** Une saisie lue en base, avant le calcul de ce que l'appelant peut en faire. */
export type WorkLogRecord = Omit<WorkLogView, 'editable'>

/** Estimation, temps saisi et reste ; sans estimation, pas de reste. */
export type TimeFigures = {
  estimateMinutes: number | null
  loggedMinutes: number
  remainingMinutes: number | null
}

/** Les sommes d'un ticket : les siennes, celles de ses sous-tâches et leur total. Lisibles par qui lit le ticket. */
export type TimeTotals = {
  own: TimeFigures
  /** Nul quand le ticket n'a pas de sous-tâche. */
  subtasks: (TimeFigures & { count: number }) | null
  total: TimeFigures
}

/** Le temps d'un ticket : ses sommes et les saisies que l'appelant a le droit de voir. */
export type TicketTime = TimeTotals & {
  /** `own` : les saisies listées sont celles de l'appelant seulement. */
  scope: 'all' | 'own'
  entries: WorkLogView[]
  /** Aujourd'hui dans le fuseau de l'appelant, `AAAA-MM-JJ` : la date proposée et la plus tardive acceptée. */
  today: string
}

/** Sommes brutes d'un ticket et de ses sous-tâches, telles que la base les rend. */
export type TimeSums = {
  logged: number
  subtaskCount: number
  subtaskEstimate: number | null
  subtaskLogged: number
}

/** Une ligne du rapport de temps. */
export type TimeReportRow = {
  /** Identifiant du groupe : un compte, un ticket, un epic ou un lundi ; `none` pour « sans epic » ou « sans auteur ». */
  key: string
  minutes: number
  /** Estimation des tickets du groupe, regroupement par ticket ou par epic seulement. */
  estimateMinutes?: number | null
  person?: UserRef | null
  ticket?: { number: number; key: string; title: string }
  epic?: { number: number; key: string; title: string } | null
  /** Lundi de la semaine, `AAAA-MM-JJ`. */
  week?: string
}

export type TimeReport = {
  from: string
  to: string
  group: TimeReportGroup
  /** `own` : le rapport ne compte que le temps de l'appelant. */
  scope: 'all' | 'own'
  totalMinutes: number
  rows: TimeReportRow[]
}

/** Une ligne de l'export : une saisie, avec son ticket et son epic. */
export type TimeExportRow = {
  workedOn: string
  person: string
  key: string
  title: string
  epic: string
  minutes: number
  note: string
}
