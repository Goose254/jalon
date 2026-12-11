// -- Imports bibliothèques --
import type { TimeReportGroup } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '@/types/issues/issues.types'

/** Estimation, temps saisi et reste, en minutes ; sans estimation, pas de reste */
export type TimeFigures = {
  estimateMinutes: number | null
  loggedMinutes: number
  remainingMinutes: number | null
}

/** Une saisie de temps telle que l'API la sert */
export type WorkLog = {
  id: string
  /** Auteur ; nul quand le compte a disparu */
  author: UserRef | null
  /** Jour travaillé, `AAAA-MM-JJ` */
  workedOn: string
  minutes: number
  note: string
  createdAt: string
  updatedAt: string
  /** Vrai quand la personne connectée peut modifier et supprimer la saisie */
  editable: boolean
}

/** Le temps d'un ticket : ses sommes, celles de ses sous-tâches, et les saisies visibles */
export type TicketTime = {
  own: TimeFigures
  /** Nul quand le ticket n'a pas de sous-tâche */
  subtasks: (TimeFigures & { count: number }) | null
  total: TimeFigures
  /** `own` : seules les saisies de la personne connectée sont listées */
  scope: 'all' | 'own'
  entries: WorkLog[]
  /** Aujourd'hui dans le fuseau de la personne, `AAAA-MM-JJ` */
  today: string
}

/** Une saisie à créer */
export type WorkLogInput = {
  minutes: number
  workedOn: string
  note: string
}

/** Les champs changés d'une saisie */
export type WorkLogChange = { id: string; change: Partial<WorkLogInput> }

/** Référence à un ticket dans le rapport */
export type TimeReportTicket = { number: number; key: string; title: string }

/** Une ligne du rapport de temps */
export type TimeReportRow = {
  key: string
  minutes: number
  estimateMinutes?: number | null
  person?: UserRef | null
  ticket?: TimeReportTicket
  epic?: TimeReportTicket | null
  /** Lundi de la semaine, `AAAA-MM-JJ` */
  week?: string
}

/** Le rapport de temps d'un projet sur une période */
export type TimeReport = {
  from: string
  to: string
  group: TimeReportGroup
  /** `own` : le rapport ne compte que le temps de la personne connectée */
  scope: 'all' | 'own'
  totalMinutes: number
  rows: TimeReportRow[]
}
