// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type {
  CalendarBand,
  CalendarItem,
  CalendarMarker,
} from '@/components/ui/organisms/types/calendar.types'
import { CATEGORY_TONE } from '@/pages/projects/tickets/shared/tickets.constants'
import { ticketPath, versionPath } from '@/router/constants'
import type {
  CalendarData,
  CalendarIssue,
  CalendarSprint,
  CalendarVersion,
} from '@/types/calendar/calendar.types'
import type { IssueFilters } from '@/types/issues/issues.types'
import { writeFilters } from '@/utils/issueFilters.utils'

/**
 * Un ticket en élément du calendrier : placé à son échéance, en retard quand elle est passée sans qu'il soit terminé
 * (`today` est le jour de la personne), déplaçable quand le serveur dit qu'elle peut le modifier.
 */
export const toCalendarItem = (
  issue: CalendarIssue,
  today: string,
  icon: ReactNode,
): CalendarItem => {
  const done: boolean = issue.status.category === 'done'

  return {
    id: issue.id,
    date: issue.dueDate ?? '',
    start: issue.startDate,
    label: issue.key,
    title: issue.title,
    href: ticketPath(issue.projectId, issue.number),
    icon,
    statusLabel: issue.status.name,
    tone: CATEGORY_TONE[issue.status.category],
    edge: issue.epicColor,
    done,
    overdue: !done && issue.dueDate !== null && issue.dueDate < today,
    movable: issue.editable,
  }
}

/** Un sprint en bande sur ses jours. */
export const toBand = (sprint: CalendarSprint): CalendarBand => ({
  id: sprint.id,
  label: sprint.name,
  start: sprint.startDate,
  end: sprint.endDate,
})

/** Une version en repère sur son jour de sortie, qui ouvre sa page. */
export const toMarker = (
  projectId: string,
  version: CalendarVersion,
  label: string,
): CalendarMarker => ({
  id: version.id,
  label,
  date: version.releaseDate,
  href: versionPath(projectId, version.id),
})

/**
 * Le calendrier après un changement d'échéance, avant la réponse du serveur : le ticket prend sa nouvelle date, et
 * quitte la liste « sans échéance » s'il y était.
 */
export const withDueDate = (
  data: CalendarData,
  issue: CalendarIssue,
  date: string,
): CalendarData => {
  const moved: CalendarIssue = { ...issue, dueDate: date }
  const fromUndated: boolean = data.undated.issues.some(
    (entry: CalendarIssue): boolean => entry.id === issue.id,
  )
  if (!fromUndated) {
    return {
      ...data,
      issues: data.issues.map((entry: CalendarIssue): CalendarIssue =>
        entry.id === issue.id ? moved : entry,
      ),
    }
  }

  return {
    ...data,
    total: data.total + 1,
    issues: [...data.issues, moved],
    undated: {
      total: Math.max(0, data.undated.total - 1),
      issues: data.undated.issues.filter((entry: CalendarIssue): boolean => entry.id !== issue.id),
    },
  }
}

/** Avancement par défaut du calendrier : « Masquer les terminés » est coché. */
export const OPEN_CATEGORIES: IssueFilters['category'] = ['todo', 'in_progress']

/** Valeurs de départ des filtres du calendrier, sous celles de l'adresse. */
export const calendarDefaults = (): IssueFilters => ({ category: OPEN_CATEGORIES })

/** Les filtres que le calendrier transmet : ceux qu'il propose, sous les noms de la liste des tickets. */
export const calendarFilters = (filters: IssueFilters, personal: boolean): IssueFilters =>
  personal
    ? { category: filters.category }
    : {
        assignee: filters.assignee,
        type: filters.type,
        parent: filters.parent,
        category: filters.category,
      }

/** Adresse d'une liste filtrée comme le calendrier : `path` suivi des paramètres de ses filtres. */
export const listHrefOf = (path: string, filters: IssueFilters): string => {
  const query: string = writeFilters(new URLSearchParams(), filters).toString()

  return query === '' ? path : `${path}?${query}`
}
