// -- Imports bibliothèques --
import type { EpicColor, IssueStatusCategory, SprintState, VersionState } from '@jalon/shared'

// -- Imports internes --
import type { IssueFilters, IssueTypeRef } from '@/types/issues/issues.types'

/** Un ticket du calendrier : de quoi le placer, l'afficher, l'ouvrir et changer son échéance */
export type CalendarIssue = {
  id: string
  /** Clé lisible, avec celle du projet : `ALP-12` */
  key: string
  number: number
  projectId: string
  title: string
  type: IssueTypeRef
  status: { id: string; name: string; category: IssueStatusCategory }
  /** Dates au format `AAAA-MM-JJ` */
  dueDate: string | null
  startDate: string | null
  /** Couleur de l'epic : la sienne pour un epic, celle de son epic parent sinon */
  epicColor: EpicColor | null
  /** Compteur d'écritures, repris par la modification de l'échéance */
  version: number
  /** Détermine si la personne peut changer l'échéance ; le serveur le décide */
  editable: boolean
}

/** Un sprint daté qui chevauche la période */
export type CalendarSprint = {
  id: string
  name: string
  state: SprintState
  startDate: string
  endDate: string
}

/** Une version dont la sortie tombe dans la période */
export type CalendarVersion = {
  id: string
  name: string
  state: VersionState
  releaseDate: string
}

/** Une lecture bornée : les premiers tickets et le total */
export type CalendarSlice = { total: number; issues: CalendarIssue[] }

/** Le calendrier d'une période, tel que l'API le sert */
export type CalendarData = CalendarSlice & {
  from: string
  to: string
  /** Aujourd'hui dans le fuseau de la personne */
  today: string
  undated: CalendarSlice
  sprints: CalendarSprint[]
  versions: CalendarVersion[]
}

/** Une lecture du calendrier : la période et les filtres ; sans projet, le calendrier personnel */
export type CalendarRequest = {
  projectId: string | null
  from: string
  to: string
  filters: IssueFilters
}
