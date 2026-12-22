/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { PEOPLE, TYPE_IDS } from '@tests/e2e/support/ticketsData'

/** Occurrence du journal telle que l'API la sert */
export type MockRecurrenceRun = {
  id: string
  at: string
  occurrence: string | null
  outcome: 'created' | 'skipped' | 'missed' | 'failed'
  reason: string | null
  issue: { key: string; number: number } | null
}

/** Récurrence telle que l'API la sert */
export type MockRecurrence = Record<string, any> & {
  id: string
  name: string
  enabled: boolean
  problems: string[]
  lastRun: MockRecurrenceRun | null
}

/** Ce que le faux serveur des récurrences retient */
export type RecurrencesApiState = {
  recurrences: MockRecurrence[]
  runs: Record<string, MockRecurrenceRun[]>
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
}

export const RECURRENCE_IDS = {
  backup: 'd0000000-0000-4000-8000-000000000001',
  report: 'd0000000-0000-4000-8000-000000000002',
}

const run = (
  id: number,
  occurrence: string | null,
  outcome: MockRecurrenceRun['outcome'],
  over: Partial<MockRecurrenceRun> = {},
): MockRecurrenceRun => ({
  id: `e0000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
  at: occurrence ?? '2026-12-18T15:12:00.000Z',
  occurrence,
  outcome,
  reason: null,
  issue: null,
  ...over,
})

const base = {
  description: null,
  waitForPrevious: false,
  occurrences: 4,
  pausedAt: null,
}

/** Deux récurrences : une qui tourne, une à corriger que cinq échecs ont mise en pause. */
export const seedRecurrences = (): MockRecurrence[] => [
  {
    ...base,
    id: RECURRENCE_IDS.backup,
    name: 'Vérifier la sauvegarde',
    enabled: true,
    typeId: TYPE_IDS.story,
    title: 'Vérifier la sauvegarde du {date}',
    priority: 'high',
    labels: ['ops'],
    assignee: { to: 'user', userId: PEOPLE.sam.id },
    assigneeUser: { ...PEOPLE.sam, avatar: { kind: 'initials' } },
    dueDays: 2,
    waitForPrevious: true,
    schedule: {
      frequency: { kind: 'weekly', every: 1, weekdays: [1, 4] },
      hour: 9,
      timeZone: 'Europe/Paris',
      startDate: '2026-12-01',
      end: { kind: 'never' },
    },
    nextRunAt: '2026-12-24T08:00:00.000Z',
    problems: [],
    lastRun: run(1, '2026-12-21T08:00:00.000Z', 'created', { issue: { key: 'ALP-3', number: 3 } }),
  },
  {
    ...base,
    id: RECURRENCE_IDS.report,
    name: 'Bilan mensuel',
    enabled: false,
    typeId: TYPE_IDS.bug,
    title: 'Bilan de {mois} {annee}',
    priority: 'medium',
    labels: [],
    assignee: { to: 'user', userId: '30000000-0000-4000-8000-000000000099' },
    assigneeUser: null,
    dueDays: null,
    schedule: {
      frequency: { kind: 'monthly', every: 1, day: 'last' },
      hour: 8,
      timeZone: 'America/New_York',
      startDate: '2026-01-01',
      end: { kind: 'never' },
    },
    nextRunAt: null,
    pausedAt: '2026-11-30T13:00:00.000Z',
    problems: ['member_unavailable'],
    lastRun: run(2, '2026-11-30T13:00:00.000Z', 'failed', { reason: 'member_unavailable' }),
  },
]

/** Journal de la première récurrence : chaque résultat, et une création à la demande. */
export const seedRuns = (): MockRecurrenceRun[] => [
  run(1, '2026-12-21T08:00:00.000Z', 'created', { issue: { key: 'ALP-3', number: 3 } }),
  run(3, null, 'created', { issue: { key: 'ALP-2', number: 2 } }),
  run(4, '2026-12-17T08:00:00.000Z', 'skipped', { reason: 'previous_open' }),
  run(5, '2026-12-14T08:00:00.000Z', 'missed'),
  run(6, '2026-12-10T08:00:00.000Z', 'failed', { reason: 'member_unavailable' }),
]

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Installe le faux serveur des récurrences du projet Alpha ; sans état fourni, aucune récurrence. */
export const installRecurrencesApi = async (
  page: Page,
  over: Partial<RecurrencesApiState> = {},
): Promise<RecurrencesApiState> => {
  const state: RecurrencesApiState = { recurrences: [], runs: {}, sent: {}, ...over }
  let counter = 100

  await page.route(
    (url: URL) => /^\/api\/projects\/[^/]+\/recurrences(\/|$)/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      if (method !== 'GET') {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }
      const match =
        /^\/projects\/([^/]+)\/recurrences(?:\/([^/]+))?(?:\/(enabled|runs|run))?$/.exec(path)
      if (!match || match[1] !== PROJECT_IDS.alpha) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      const [, , id, sub] = match
      if (id === undefined && method === 'GET') {
        return json(route, { recurrences: state.recurrences })
      }
      if (id === undefined) {
        const created = {
          ...base,
          ...body,
          id: `d0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
          enabled: true,
          assigneeUser: null,
          occurrences: 0,
          nextRunAt: '2026-12-28T08:00:00.000Z',
          problems: [],
          lastRun: null,
        } as unknown as MockRecurrence
        state.recurrences.push(created)

        return json(route, created, 201)
      }
      const found = state.recurrences.find((recurrence) => recurrence.id === id)
      if (found === undefined) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      if (sub === 'runs') {
        return json(route, { runs: state.runs[found.id] ?? [] })
      }
      if (sub === 'run') {
        return json(route, { issue: { key: 'ALP-4', number: 4 } }, 201)
      }
      if (method === 'DELETE') {
        state.recurrences = state.recurrences.filter((recurrence) => recurrence !== found)

        return route.fulfill({ status: 204 })
      }
      Object.assign(found, body)
      if (sub === 'enabled') {
        found['nextRunAt'] = found.enabled ? '2026-12-24T08:00:00.000Z' : null
      }

      return json(route, found)
    },
  )

  return state
}
