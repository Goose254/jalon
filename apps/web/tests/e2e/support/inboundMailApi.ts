import type { Page, Route } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'

/** Ce que le faux serveur du courriel entrant retient : la section, le résultat de l'essai et les corps reçus. */
export type InboundMailApiState = {
  testResult: string
  sent: Record<string, unknown[]>
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const saved = <T>(value: T): { value: T; source: 'database'; locked: false } => ({
  value,
  source: 'database',
  locked: false,
})

const unset = { source: 'unset' as const, locked: false }

/** Paramètres de l'instance des autres sections : courrier sortant réglé, connexion unique absente. */
export const SETTINGS_VIEW = {
  general: {
    name: saved('Atelier'),
    timezone: saved('Europe/Paris'),
    dateFormat: saved('long'),
    language: saved('fr'),
  },
  mail: {
    configured: true,
    host: saved('smtp.example.com'),
    port: saved(587),
    security: saved('starttls'),
    user: saved('robot'),
    password: { set: true, setAt: '2026-11-19T10:00:00.000Z', source: 'database', locked: false },
    fromName: { value: null, ...unset },
    fromAddress: saved('jalon@example.com'),
  },
  sso: {
    configured: false,
    issuer: { value: null, ...unset },
    clientId: { value: null, ...unset },
    clientSecret: { set: false, setAt: null, ...unset },
    buttonLabel: saved('GitLab'),
    accessRequests: saved(true),
    callbackUrl: 'http://localhost:5180/api/auth/oidc/callback',
  },
  environment: { appOrigin: 'http://localhost:5180', nodeEnv: 'development', items: [] },
}

export const INBOUND_VIEW = {
  configured: true,
  enabled: saved(true),
  host: saved('imap.example.com'),
  port: saved(993),
  security: saved('tls'),
  user: saved('jalon'),
  password: { set: true, setAt: '2026-12-14T10:00:00.000Z', source: 'database', locked: false },
  folder: saved('INBOX'),
  address: saved('jalon@example.com'),
  authservId: saved('mx.example.com'),
  intervalMinutes: saved(5),
  afterProcessing: saved('move'),
  processedFolder: saved('Jalon'),
  lastPoll: { at: '2026-12-15T09:00:00.000Z', result: 'ok', processed: 2 },
}

export const INBOUND_LOG = {
  entries: [
    {
      id: 'l1',
      at: '2026-12-15T09:00:00.000Z',
      sender: 'camille.martin@example.com',
      senderDomain: null,
      kind: 'ticket',
      project: { id: 'p1', key: 'ALP', name: 'Refonte du portail' },
      issue: { key: 'ALP-12', number: 12 },
      outcome: 'accepted',
      reason: null,
    },
    {
      id: 'l2',
      at: '2026-12-15T08:40:00.000Z',
      sender: 'sam.durand@example.com',
      senderDomain: null,
      kind: 'ticket',
      project: { id: 'p1', key: 'ALP', name: 'Refonte du portail' },
      issue: null,
      outcome: 'refused',
      reason: 'no_permission',
    },
    {
      id: 'l3',
      at: '2026-12-15T08:00:00.000Z',
      sender: null,
      senderDomain: 'stranger.example.org',
      kind: null,
      project: null,
      issue: null,
      outcome: 'refused',
      reason: 'unknown_sender',
    },
  ],
  nextCursor: null,
}

/** L'administration d'un administrateur de l'instance, avec ses paramètres et la section du courriel entrant. */
export const installInboundMailApi = async (
  page: Page,
  over: Partial<InboundMailApiState> = {},
): Promise<InboundMailApiState> => {
  const state: InboundMailApiState = { testResult: 'ok', sent: {}, ...over }
  await installAdminApi(page)
  await page.route('**/api/admin/settings', (route: Route) => json(route, SETTINGS_VIEW))
  await page.route('**/api/admin/inbound-mail**', async (route: Route) => {
    const request = route.request()
    const path: string = new URL(request.url()).pathname.replace('/api', '')
    const key = `${request.method()} ${path}`
    if (request.method() !== 'GET') {
      ;(state.sent[key] ??= []).push(request.postDataJSON() as unknown)
    }
    if (key === 'GET /admin/inbound-mail') {
      return json(route, INBOUND_VIEW)
    }
    if (key === 'GET /admin/inbound-mail/log') {
      return json(route, INBOUND_LOG)
    }
    if (key === 'POST /admin/inbound-mail/test') {
      return json(route, { result: state.testResult })
    }
    if (key === 'PUT /admin/inbound-mail') {
      return route.fulfill({ status: 204 })
    }

    return json(route, {}, 404)
  })

  return state
}
