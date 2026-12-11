import { type Page, type Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import type { TicketsApiState } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, type MockIssue } from '@tests/e2e/support/ticketsData'

/** Faux serveur du calendrier : il lit les tickets du faux serveur des tickets, que ses PATCH modifient. */
export type CalendarApiState = {
  /** Aujourd'hui pour le serveur, dans le fuseau de la personne */
  today: string
  /** Détermine si la personne peut modifier les tickets des projets */
  editable: boolean
  sprints: {
    id: string
    name: string
    state: 'planned' | 'active' | 'closed'
    startDate: string
    endDate: string
  }[]
  versions: {
    id: string
    name: string
    state: 'unreleased' | 'released' | 'archived'
    releaseDate: string
  }[]
  /** Paramètres reçus, dans l'ordre des lectures */
  reads: URLSearchParams[]
  exports: string[]
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const inRange = (issue: MockIssue, from: string, to: string): boolean =>
  issue.dueDate !== null &&
  ((issue.dueDate >= from && issue.dueDate <= to) ||
    (issue.startDate !== null && issue.startDate <= to && issue.dueDate >= from))

const matches = (issue: MockIssue, params: URLSearchParams): boolean => {
  const categories: string[] = params.getAll('category')
  const types: string[] = params.getAll('type')
  const assignees: string[] = params
    .getAll('assignee')
    .map((value: string): string => (value === 'me' ? PEOPLE.ada.id : value))
  const parent: string | null = params.get('parent')

  return (
    (categories.length === 0 || categories.includes(issue.status.category)) &&
    (types.length === 0 || types.includes(issue.type.id)) &&
    (assignees.length === 0 || assignees.includes(issue.assignee?.id ?? 'none')) &&
    (parent === null || (parent === 'none' ? issue.parent === null : issue.parent?.id === parent))
  )
}

const toCalendar = (issue: MockIssue, editable: boolean) => ({
  id: issue.id,
  key: issue.key,
  number: issue.number,
  projectId: issue.projectId,
  title: issue.title,
  type: { ...issue.type, isSubtask: false },
  status: issue.status,
  dueDate: issue.dueDate,
  startDate: issue.startDate,
  epicColor: issue.type.isEpic ? issue.epicColor : (issue.parent?.epicColor ?? null),
  version: issue.version,
  editable,
})

/** Installe le faux serveur du calendrier d'un projet et de « Mes tickets », et de leurs exports. */
export const installCalendarApi = async (
  page: Page,
  tickets: TicketsApiState,
  over: Partial<CalendarApiState> = {},
): Promise<CalendarApiState> => {
  const state: CalendarApiState = {
    today: '2026-12-10',
    editable: true,
    sprints: [],
    versions: [],
    reads: [],
    exports: [],
    ...over,
  }

  await page.route(
    (url: URL) => /^\/api\/(projects\/[^/]+|me)\/calendar(\/export)?$/.test(url.pathname),
    async (route: Route) => {
      const url = new URL(route.request().url())
      const personal: boolean = url.pathname.startsWith('/api/me/')
      if (url.pathname.endsWith('/export')) {
        state.exports.push(url.search)

        return route.fulfill({
          status: 200,
          contentType: 'text/calendar; charset=utf-8',
          headers: { 'content-disposition': 'attachment; filename="ALP-calendrier.ics"' },
          body: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n',
        })
      }
      state.reads.push(url.searchParams)
      const from: string = url.searchParams.get('from') ?? ''
      const to: string = url.searchParams.get('to') ?? ''
      const scope: MockIssue[] = personal
        ? [...tickets.issues, ...tickets.otherIssues].filter(
            (issue: MockIssue): boolean => issue.assignee?.id === PEOPLE.ada.id,
          )
        : tickets.issues.filter(
            (issue: MockIssue): boolean => issue.projectId === PROJECT_IDS.alpha,
          )
      const shown: MockIssue[] = scope.filter((issue: MockIssue): boolean =>
        matches(issue, url.searchParams),
      )
      const dated: MockIssue[] = shown.filter((issue: MockIssue): boolean =>
        inRange(issue, from, to),
      )
      const undated: MockIssue[] = shown.filter(
        (issue: MockIssue): boolean => issue.dueDate === null && issue.status.category !== 'done',
      )
      const editableOf = (issue: MockIssue): boolean =>
        state.editable && issue.projectId === PROJECT_IDS.alpha

      return json(route, {
        from,
        to,
        today: state.today,
        total: dated.length,
        issues: dated.map((issue: MockIssue) => toCalendar(issue, editableOf(issue))),
        undated: {
          total: undated.length,
          issues: undated.map((issue: MockIssue) => toCalendar(issue, editableOf(issue))),
        },
        sprints: personal
          ? []
          : state.sprints.filter((sprint) => sprint.startDate <= to && sprint.endDate >= from),
        versions: personal
          ? []
          : state.versions.filter(
              (version) => version.releaseDate >= from && version.releaseDate <= to,
            ),
      })
    },
  )

  return state
}
