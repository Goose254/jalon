import type { Page, Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

export const GUEST_IDS = {
  claire: '70000000-0000-4000-8000-000000000001',
  bruno: '70000000-0000-4000-8000-000000000002',
}

/** Ce que les faux serveurs des membres ont reçu, et l'état qu'ils tiennent. */
export type GuestMembersState = {
  /** Corps reçus, par « MÉTHODE /chemin » sans `/api` */
  sent: Record<string, unknown[]>
  canManage: boolean
  shares: Record<string, unknown>[]
  instanceEnabled: boolean
  scopeEnabled: boolean
  /** Adresse que le serveur refuse d'inviter */
  refusedEmail: string
  admin: {
    enabled: boolean
    guests: Record<string, unknown>[]
    scopeChoices: { kind: string; id: string; name: string }[]
  }
}

const share = (id: string, guestId: string, guestName: string, level: string) => ({
  id,
  guestId,
  guestName,
  level,
  expiresAt: '2027-01-31T22:59:59.000Z',
  createdAt: '2026-12-01T09:00:00.000Z',
  live: true,
})

const scopeGuest = (state: GuestMembersState) => ({
  id: GUEST_IDS.claire,
  displayName: 'Claire Externe',
  email: 'claire@example.test',
  status: 'active',
  shares: state.shares.map((one) => ({
    ...one,
    target: { kind: 'ticket', key: 'ALP-2', number: 2, pageId: null },
    title: 'Page de connexion',
  })),
})

/**
 * Faux serveurs des écrans des membres pour l'accès invité : partages d'un ticket, visibilité d'un commentaire,
 * invités du projet et administration. Installés après les écrans des tickets, ils passent avant eux.
 */
export const installGuestMembersApi = async (
  page: Page,
  over: Partial<GuestMembersState> = {},
): Promise<GuestMembersState> => {
  const state: GuestMembersState = {
    sent: {},
    canManage: true,
    shares: [share('s1', GUEST_IDS.claire, 'Claire Externe', 'comment')],
    instanceEnabled: true,
    scopeEnabled: true,
    refusedEmail: 'sam@example.com',
    admin: {
      enabled: true,
      guests: [
        {
          id: GUEST_IDS.claire,
          displayName: 'Claire Externe',
          email: 'claire@example.test',
          status: 'active',
          createdAt: '2026-11-20T09:00:00.000Z',
          lastSignInAt: '2026-12-13T09:00:00.000Z',
          scopes: [{ kind: 'project', id: PROJECT_IDS.alpha, name: 'Refonte du portail' }],
          shares: [
            {
              ...share('s1', GUEST_IDS.claire, 'Claire Externe', 'comment'),
              target: { kind: 'ticket', key: 'ALP-2', number: 2, pageId: null },
              title: 'Page de connexion',
              scopeName: 'Refonte du portail',
            },
          ],
        },
      ],
      scopeChoices: [
        { kind: 'project', id: PROJECT_IDS.alpha, name: 'Refonte du portail' },
        { kind: 'space', id: '71000000-0000-4000-8000-000000000001', name: 'Documentation client' },
      ],
    },
    ...over,
  }
  const summary = () => ({
    liveCount: state.shares.length,
    canManage: state.canManage,
    shares: state.canManage ? state.shares : [],
    candidates: state.canManage
      ? [
          { id: GUEST_IDS.claire, displayName: 'Claire Externe' },
          { id: GUEST_IDS.bruno, displayName: 'Bruno Dehors' },
        ]
      : [],
  })
  const scopeView = () => ({
    instanceEnabled: state.instanceEnabled,
    enabled: state.scopeEnabled,
    guests: [scopeGuest(state)],
  })
  const project: string = `/projects/${PROJECT_IDS.alpha}`

  await page.route(
    (url: URL) =>
      /\/guest-shares|\/guest-visibility|\/guests(\/|$)|\/admin\/guests/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const path: string = new URL(request.url()).pathname.replace('/api', '')
      const key: string = `${request.method()} ${path}`
      const raw: string | null = request.postData()
      const body = raw === null ? {} : (JSON.parse(raw) as Record<string, unknown>)
      if (raw !== null) {
        ;(state.sent[key] ??= []).push(body)
      }

      if (key === `GET ${project}/issues/2/guest-shares`) return json(route, summary())
      if (key === `POST ${project}/issues/2/guest-shares`) {
        state.shares.push(
          share(
            `s${state.shares.length + 1}`,
            String(body['guestId']),
            'Bruno Dehors',
            String(body['level']),
          ),
        )

        return json(route, summary())
      }
      if (key.startsWith(`DELETE ${project}/issues/2/guest-shares/`)) {
        const id: string = key.split('/').pop() ?? ''
        state.shares = state.shares.filter((one) => one['id'] !== id)

        return json(route, summary())
      }
      if (key.endsWith('/guest-visibility')) {
        return json(route, {
          id: path.split('/').at(-2),
          author: null,
          body: { type: 'doc', content: [] },
          createdAt: '2026-12-01T09:00:00.000Z',
          editedAt: null,
          guestVisible: body['visible'] === true,
          byGuest: false,
        })
      }
      if (key === `GET ${project}/guests`) return json(route, scopeView())
      if (key === `PUT ${project}/guests/settings`) {
        state.scopeEnabled = body['enabled'] === true

        return json(route, scopeView())
      }
      if (key === 'GET /admin/guests') return json(route, state.admin)
      if (key === 'POST /admin/guests') {
        return body['email'] === state.refusedEmail
          ? json(route, { statusCode: 409, reason: 'guest_email_refused' }, 409)
          : json(route, state.admin)
      }
      if (key.endsWith('/scopes')) {
        const choice = state.admin.scopeChoices.find((one) => one.id === body['id'])
        state.admin.guests = state.admin.guests.map((guest) => ({
          ...guest,
          scopes: [...(guest['scopes'] as unknown[]), choice],
        }))

        return json(route, state.admin)
      }
      if (key === 'PUT /admin/guests/settings') {
        state.admin.enabled = body['enabled'] === true

        return json(route, state.admin)
      }
      if (key.endsWith('/deactivate')) {
        state.admin.guests = state.admin.guests.map((guest) => ({
          ...guest,
          status: 'deactivated',
        }))

        return json(route, state.admin)
      }

      return json(route, { statusCode: 404 }, 404)
    },
  )

  return state
}
