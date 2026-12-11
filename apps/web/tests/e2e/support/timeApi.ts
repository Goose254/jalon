/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { installReportsApi } from '@tests/e2e/support/overviewApi'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { installTicketsApi, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { PEOPLE } from '@tests/e2e/support/ticketsData'

/** Jour « aujourd'hui » des maquettes, un jeudi. */
export const TIME_TODAY = '2026-12-10'

/** Permissions d'un membre : il saisit son temps, ne voit que le sien. */
export const TIME_MEMBER: string[] = [...WORKER_PERMISSIONS, 'issue.time.log']

/** Permissions d'un responsable : il voit et gère le temps de chacun. */
export const TIME_LEAD: string[] = [...TIME_MEMBER, 'issue.time.manage', 'project.time.report']

/** Une saisie telle que le faux serveur la garde */
export type MockWorkLog = {
  id: string
  issue: number
  author: { id: string; displayName: string } | null
  workedOn: string
  minutes: number
  note: string
}

/** Ce que le faux serveur du temps retient */
export type TimeApiState = {
  permissions: string[]
  estimates: Record<number, number | null>
  logs: MockWorkLog[]
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** Requêtes reçues par le rapport et l'export */
  seen: string[]
}

/** Deux saisies sur le ticket 2 : une d'Ada (la personne connectée), une de Sam. */
export const seedLogs = (): MockWorkLog[] => [
  {
    id: 'w1',
    issue: 2,
    author: PEOPLE.ada,
    workedOn: '2026-12-09',
    minutes: 90,
    note: 'Maquette du formulaire',
  },
  { id: 'w2', issue: 2, author: PEOPLE.sam, workedOn: '2026-12-08', minutes: 60, note: 'Revue' },
]

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const figures = (estimate: number | null, logged: number) => ({
  estimateMinutes: estimate,
  loggedMinutes: logged,
  remainingMinutes: estimate === null ? null : Math.max(0, estimate - logged),
})

const REPORT_ROWS: Record<string, any[]> = {
  person: [
    { key: PEOPLE.ada.id, minutes: 330, person: PEOPLE.ada },
    { key: PEOPLE.sam.id, minutes: 180, person: PEOPLE.sam },
  ],
  ticket: [
    {
      key: 't2',
      minutes: 390,
      estimateMinutes: 240,
      ticket: { number: 2, key: 'ALP-2', title: 'Page de connexion' },
    },
    {
      key: 't3',
      minutes: 120,
      estimateMinutes: null,
      ticket: { number: 3, key: 'ALP-3', title: 'Mettre à jour la documentation' },
    },
  ],
  epic: [
    {
      key: 'e1',
      minutes: 390,
      estimateMinutes: 480,
      epic: { number: 1, key: 'ALP-1', title: "Refonte de l'accueil" },
    },
    { key: 'none', minutes: 120, estimateMinutes: null, epic: null },
  ],
  week: [
    { key: '2026-11-30', minutes: 210, week: '2026-11-30' },
    { key: '2026-12-07', minutes: 300, week: '2026-12-07' },
  ],
}

/**
 * Faux serveurs du projet Alpha avec le suivi du temps (ou sans, `enabled` faux), de ses tickets, de ses rapports et
 * du temps lui-même. Le temps d'autrui n'est servi qu'avec `project.time.report`, comme le fait le serveur.
 */
export const installTimeScreens = async (
  page: Page,
  permissions: string[],
  enabled: boolean = true,
  over: Partial<TimeApiState> = {},
): Promise<TimeApiState> => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        category: 'Interne',
        permissions,
        timeTrackingEnabled: enabled,
      }),
    ],
  })
  await installTicketsApi(page)
  await installReportsApi(page)
  const state: TimeApiState = {
    permissions,
    estimates: { 2: 120 },
    logs: seedLogs(),
    sent: {},
    seen: [],
    ...over,
  }
  const seesAll = (): boolean => state.permissions.includes('project.time.report')
  const manages = (): boolean => state.permissions.includes('issue.time.manage')
  let counter = 10

  const ticketTime = (number: number) => {
    const logs = state.logs.filter((log) => log.issue === number)
    const logged = logs.reduce((sum, log) => sum + log.minutes, 0)
    const own = figures(state.estimates[number] ?? null, logged)

    return {
      own,
      subtasks: null,
      total: own,
      scope: seesAll() ? 'all' : 'own',
      entries: logs
        .filter((log) => seesAll() || log.author?.id === PEOPLE.ada.id)
        .sort((a, b) => b.workedOn.localeCompare(a.workedOn))
        .map(({ issue: _issue, ...log }) => ({
          ...log,
          createdAt: `${log.workedOn}T10:00:00.000Z`,
          updatedAt: `${log.workedOn}T10:00:00.000Z`,
          editable: manages() || log.author?.id === PEOPLE.ada.id,
        })),
      today: TIME_TODAY,
    }
  }

  await page.route(
    (url: URL) => /^\/api\/projects\/[^/]+\/issues\/\d+\/time(\/|$)/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }
      const match = /\/issues\/(\d+)\/time(?:\/(entries|estimate))?(?:\/([^/]+))?$/.exec(path)!
      const number = Number(match[1])
      const [, , section, id] = match

      if (section === undefined) {
        return json(route, ticketTime(number))
      }
      if (section === 'estimate') {
        state.estimates[number] = body!['minutes']

        return json(route, ticketTime(number))
      }
      if (id === undefined) {
        const created: MockWorkLog = {
          id: `w${++counter}`,
          issue: number,
          author: PEOPLE.ada,
          workedOn: body!['workedOn'],
          minutes: body!['minutes'],
          note: body!['note'] ?? '',
        }
        state.logs.push(created)

        return json(route, { ...created, createdAt: '', updatedAt: '', editable: true }, 201)
      }
      const found = state.logs.find((log) => log.id === id)
      if (found === undefined) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      if (method === 'DELETE') {
        state.logs = state.logs.filter((log) => log !== found)

        return route.fulfill({ status: 204 })
      }
      Object.assign(found, body)

      return json(route, { ...found, createdAt: '', updatedAt: '', editable: true })
    },
  )

  await page.route(
    (url: URL) => /^\/api\/projects\/[^/]+\/reports\/time(\/|$)/.test(url.pathname),
    async (route: Route) => {
      const url = new URL(route.request().url())
      state.seen.push(`${url.pathname.replace('/api', '')}${url.search}`)
      if (url.pathname.endsWith('/export')) {
        return route.fulfill({
          status: 200,
          contentType: 'text/csv; charset=utf-8',
          headers: { 'content-disposition': 'attachment; filename="ALP-temps.csv"' },
          body: '﻿date;person;key\r\n',
        })
      }
      const group = url.searchParams.get('group') ?? 'person'
      const rows = seesAll()
        ? REPORT_ROWS[group]!
        : group === 'person'
          ? [REPORT_ROWS['person']![0]]
          : REPORT_ROWS[group]!.map((row) => ({ ...row, minutes: Math.round(row.minutes / 2) }))

      return json(route, {
        from: url.searchParams.get('from'),
        to: url.searchParams.get('to'),
        group,
        scope: seesAll() ? 'all' : 'own',
        totalMinutes: rows.reduce((sum: number, row: any) => sum + row.minutes, 0),
        rows,
      })
    },
  )

  return state
}
