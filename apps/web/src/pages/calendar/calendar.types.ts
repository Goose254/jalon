// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { CalendarPeriod } from '@/components/ui/organisms/types/calendar.types'
import type { CalendarData, CalendarIssue, CalendarRequest } from '@/types/calendar/calendar.types'

/** Période et options d'affichage du calendrier, portées par l'adresse */
export type CalendarPeriodState = {
  period: CalendarPeriod
  setPeriod: (period: CalendarPeriod) => void
  /** Détermine si les tickets datés d'un début s'étendent en barres */
  showPeriods: boolean
  setShowPeriods: (show: boolean) => void
}

/** Propriétés du calendrier des tickets, commun au projet et à « Mes tickets » */
export type TicketCalendarProps = {
  /** Projet affiché ; `null` pour le calendrier personnel */
  projectId: string | null
  /** La lecture en cours : période et filtres */
  request: CalendarRequest
  data: CalendarData | undefined
  busy: boolean
  state: CalendarPeriodState
  /** Adresse de la liste filtrée des tickets sans échéance */
  listHref: string
  /** Filtres au-dessus de la grille */
  filters?: ReactNode
}

/** Variables d'un changement d'échéance */
export type RescheduleVariables = {
  issue: CalendarIssue
  date: string
}

/** Changement d'échéance avec mise à jour immédiate, et ce que l'écran en dit */
export type Reschedule = {
  move: (issue: CalendarIssue, date: string) => void
  /** Refus à afficher sous la barre ; `null` sans refus */
  notice: string | null
  dismiss: () => void
  /** Dernier message pour la région annoncée */
  announcement: string
}

/** Propriétés de la boîte « Changer l'échéance » */
export type RescheduleDialogProps = {
  /** Ticket dont on change l'échéance ; `null` boîte fermée */
  issue: CalendarIssue | null
  onCancel: () => void
  onConfirm: (date: string) => void
}

/** Propriétés du bouton d'export iCalendar */
export type CalendarExportButtonProps = {
  request: CalendarRequest
}
