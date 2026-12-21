// -- Imports internes --
import type { SprintTimeLeft } from '@/pages/projects/overview/overview.types'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import { addDays } from '@/utils/calendarDate.utils'

/** Jours après aujourd'hui que couvre « échéance proche », aujourd'hui compris : la borne du serveur. */
export const SOON_DAYS: number = 7

/** Au-delà, la description se replie sur quelques lignes avec « Afficher plus ». */
const LONG_DESCRIPTION_CHARS: number = 280
const LONG_DESCRIPTION_LINES: number = 4

/** Les catégories non terminées, telles que le filtre `category` de la liste les écrit. */
const UNRESOLVED: readonly [string, string][] = [
  ['category', 'todo'],
  ['category', 'in_progress'],
]

/**
 * Adresse de la liste des tickets avec ces filtres. Les sous-tâches y sont des lignes, comme dans les comptes du
 * tableau de bord : le nombre lu sur la tuile est celui de la liste.
 */
export const ticketsListPath = (
  projectId: string,
  filters: readonly [string, string][] = [],
): string => {
  const search: URLSearchParams = new URLSearchParams([...filters, ['subtasks', 'true']])

  return `${projectPath(projectId, PROJECT_TABS.tickets)}?${search.toString()}`
}

export const statusTicketsPath = (projectId: string, statusId: string): string =>
  ticketsListPath(projectId, [['status', statusId]])

/** Les tickets non terminés en retard : échéance au plus tard hier, du plus ancien au plus récent. */
export const overdueTicketsPath = (projectId: string, today: string): string =>
  ticketsListPath(projectId, [
    ...UNRESOLVED,
    ['dueBefore', addDays(today, -1)],
    ['sort', 'dueDate'],
    ['order', 'asc'],
  ])

/** Les tickets non terminés à échéance d'aujourd'hui à dans `SOON_DAYS` jours. */
export const dueSoonTicketsPath = (projectId: string, today: string): string =>
  ticketsListPath(projectId, [
    ...UNRESOLVED,
    ['dueAfter', today],
    ['dueBefore', addDays(today, SOON_DAYS)],
    ['sort', 'dueDate'],
    ['order', 'asc'],
  ])

/** Les tickets en cours sans changement avant `before` (date du serveur), les plus anciens d'abord. */
export const stalledTicketsPath = (projectId: string, before: string): string =>
  ticketsListPath(projectId, [
    ['category', 'in_progress'],
    ['updatedBefore', before],
    ['sort', 'updated'],
    ['order', 'asc'],
  ])

/** Les tickets non terminés d'un responsable, ou sans responsable avec `none`. */
export const assigneeTicketsPath = (projectId: string, assignee: string): string =>
  ticketsListPath(projectId, [['assignee', assignee], ...UNRESOLVED])

/** Ce qui reste du sprint : des jours, le dernier jour, une fin dépassée, ou pas de fin prévue. */
export const sprintTimeLeft = (daysLeft: number | null): SprintTimeLeft => {
  if (daysLeft === null) {
    return { kind: 'noEnd' }
  }
  if (daysLeft > 0) {
    return { kind: 'left', days: daysLeft }
  }

  return daysLeft === 0 ? { kind: 'lastDay' } : { kind: 'over', days: -daysLeft }
}

/** Vrai quand la description mérite d'être repliée : longue, ou sur plusieurs paragraphes. */
export const isLongDescription = (text: string): boolean =>
  text.length > LONG_DESCRIPTION_CHARS || text.split('\n').length > LONG_DESCRIPTION_LINES
