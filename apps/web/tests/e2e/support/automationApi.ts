/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { STATUS_IDS } from '@tests/e2e/support/ticketsData'

/** Exécution d'une règle telle que l'API la sert */
export type MockRun = {
  id: string
  at: string
  issueKey: string
  outcome: 'ok' | 'failed'
  reason: string | null
}

/** Règle d'automatisation telle que l'API la sert */
export type MockRule = {
  id: string
  name: string
  enabled: boolean
  position: number
  trigger: Record<string, unknown>
  conditions: Record<string, unknown>
  actions: Record<string, unknown>[]
  problems: string[]
  lastRun: MockRun | null
  createdAt: string
  updatedAt: string
}

/** Ce que le faux serveur des règles retient */
export type AutomationApiState = {
  rules: MockRule[]
  runs: Record<string, MockRun[]>
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
}

export const RULE_IDS = {
  deliver: 'b0000000-0000-4000-8000-000000000001',
  remind: 'b0000000-0000-4000-8000-000000000002',
}

const CREATED = '2026-12-01T09:00:00.000Z'

/** Deux règles : une qui tourne, une à corriger dont la dernière exécution a échoué. */
export const seedRules = (): MockRule[] => [
  {
    id: RULE_IDS.deliver,
    name: 'Livrer',
    enabled: true,
    position: 0,
    trigger: { type: 'issue.transitioned', toStatusId: STATUS_IDS.done, toCategory: null },
    conditions: {},
    actions: [
      { type: 'assign', to: 'nobody', userId: null },
      { type: 'label.add', label: 'livré' },
    ],
    problems: [],
    lastRun: {
      id: 'c0000000-0000-4000-8000-000000000001',
      at: '2026-12-09T10:00:00.000Z',
      issueKey: 'ALP-3',
      outcome: 'ok',
      reason: null,
    },
    createdAt: CREATED,
    updatedAt: CREATED,
  },
  {
    id: RULE_IDS.remind,
    name: 'Relancer Sam',
    enabled: true,
    position: 1,
    trigger: { type: 'issue.stale', days: 7 },
    conditions: { priorities: ['high'] },
    actions: [{ type: 'notify', to: 'user', userId: '30000000-0000-4000-8000-000000000099' }],
    problems: ['member_unavailable'],
    lastRun: {
      id: 'c0000000-0000-4000-8000-000000000002',
      at: '2026-12-09T11:00:00.000Z',
      issueKey: 'ALP-2',
      outcome: 'failed',
      reason: 'member_unavailable',
    },
    createdAt: CREATED,
    updatedAt: CREATED,
  },
]

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Installe le faux serveur des règles d'automatisation du projet Alpha ; sans état fourni, aucune règle. */
export const installAutomationApi = async (
  page: Page,
  over: Partial<AutomationApiState> = {},
): Promise<AutomationApiState> => {
  const state: AutomationApiState = { rules: [], runs: {}, sent: {}, ...over }
  let counter = 100

  await page.route(
    (url: URL) => /^\/api\/projects\/[^/]+\/automation-rules(\/|$)/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }
      const match =
        /^\/projects\/([^/]+)\/automation-rules(?:\/([^/]+))?(?:\/(enabled|runs))?$/.exec(path)
      if (!match || match[1] !== PROJECT_IDS.alpha) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      const [, , id, sub] = match
      if (id === undefined && method === 'GET') {
        return json(route, { rules: state.rules })
      }
      if (id === undefined && method === 'POST') {
        const created: MockRule = {
          id: `b0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
          enabled: true,
          position: state.rules.length,
          problems: [],
          lastRun: null,
          createdAt: CREATED,
          updatedAt: CREATED,
          ...(body as Pick<MockRule, 'name' | 'trigger' | 'conditions' | 'actions'>),
        }
        state.rules.push(created)

        return json(route, created, 201)
      }
      if (id === 'order' && method === 'PUT') {
        const ids = body!['ids'] as string[]
        state.rules = ids.map((ruleId: string, position: number) => ({
          ...state.rules.find((rule) => rule.id === ruleId)!,
          position,
        }))

        return json(route, { rules: state.rules })
      }
      const found = state.rules.find((rule) => rule.id === id)
      if (found === undefined) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      if (sub === 'runs') {
        return json(route, { runs: state.runs[found.id] ?? [] })
      }
      if (method === 'DELETE') {
        state.rules = state.rules.filter((rule) => rule !== found)

        return route.fulfill({ status: 204 })
      }
      Object.assign(found, body)

      return json(route, found)
    },
  )

  return state
}
