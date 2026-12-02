import { keysValidInScope } from '@jalon/shared'
import type { Page, Request, Route } from '@playwright/test'

/** Identifiants fixes des données fictives, pour les retrouver dans les assertions. */
export const IDS = {
  self: '00000000-0000-4000-8000-000000000001',
  sam: '00000000-0000-4000-8000-000000000002',
  noa: '00000000-0000-4000-8000-000000000003',
  max: '00000000-0000-4000-8000-000000000004',
  request: '00000000-0000-4000-8000-0000000000b1',
}

type MockUser = {
  id: string
  email: string
  displayName: string
  status: 'invited' | 'active' | 'deactivated'
  isInstanceAdmin: boolean
  createdAt: string
  lastSignInAt: string | null
  signInProviders: string[]
  openLink: { id: string; purpose: string; expiresAt: string } | null
}

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString()

const user = (id: string, name: string, over: Partial<MockUser> = {}): MockUser => ({
  id,
  email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
  displayName: name,
  status: 'active',
  isInstanceAdmin: false,
  createdAt: '2026-03-03T09:00:00.000Z',
  lastSignInAt: minutesAgo(90),
  signInProviders: ['local'],
  openLink: null,
  ...over,
})

const sessions = (): unknown[] => [
  {
    ref: 'ref-1',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
    ip: '203.0.113.24',
    method: 'local',
    createdAt: minutesAgo(600),
    lastSeenAt: minutesAgo(4),
  },
  {
    ref: 'ref-2',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
    ip: '198.51.100.7',
    method: 'local',
    createdAt: minutesAgo(3000),
    lastSeenAt: minutesAgo(1500),
  },
]

/** Ce que le faux serveur retient : les requêtes reçues et l'état modifiable. */
export type AdminApiState = {
  users: MockUser[]
  requests: Request[]
  sessionRefs: string[]
  /** Renvoie 409 à la désactivation quand vrai */
  conflictOnDeactivate: boolean
  mailSent: boolean
  pendingRequest: boolean
  /** La demande en attente porte l'adresse d'un compte existant (Sam Durand) quand vrai */
  requestMatchesAccount: boolean
  /** Assistants connectés encore actifs, tous au compte de Sam Durand */
  assistantIds: string[]
}

/** L'assistant connecté de Sam Durand, tel que l'administration le lit. */
const ASSISTANT = {
  clientName: 'Claude Code',
  access: 'write',
  limits: null,
  createdAt: '2026-11-20T08:00:00.000Z',
  expiresAt: '2027-02-18T08:00:00.000Z',
  lastUsedAt: '2026-11-30T08:00:00.000Z',
  lastUsedIp: '203.0.113.24',
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const auditPage = (cursor: string | null, category: string | null): unknown => {
  const event = (index: number, action: string): unknown => ({
    id: `00000000-0000-4000-8000-00000000${String(index).padStart(4, '0')}`,
    createdAt: minutesAgo(index * 40),
    action,
    targetType: 'user',
    targetId: IDS.sam,
    data: null,
    ip: '203.0.113.24',
    actor:
      action === 'auth.password.failure'
        ? null
        : { id: IDS.self, displayName: 'Ada Admin', email: 'ada.admin@example.com' },
  })
  const actions: string[] =
    category === 'invitation'
      ? ['invitation.create']
      : [
          'auth.password.success',
          'auth.password.failure',
          'user.deactivate',
          'future.unknown_action',
        ]

  return cursor === null
    ? {
        events: actions.map((action, index) => event(index + 1, action)),
        nextCursor: category === null ? 'next' : null,
      }
    : { events: [event(50, 'user.reactivate')], nextCursor: null }
}

/** Installe un faux serveur d'administration : toutes les routes `/api` sont interceptées, aucune ne sort du navigateur. */
export const installAdminApi = async (
  page: Page,
  over: Partial<AdminApiState> = {},
): Promise<AdminApiState> => {
  const state: AdminApiState = {
    users: [
      user(IDS.self, 'Ada Admin', { isInstanceAdmin: true, lastSignInAt: minutesAgo(5) }),
      user(IDS.sam, 'Sam Durand'),
      user(IDS.noa, 'Noa Invite', {
        status: 'invited',
        lastSignInAt: null,
        signInProviders: [],
        openLink: { id: 'inv-open', purpose: 'invite', expiresAt: '2026-11-30T09:00:00.000Z' },
      }),
      user(IDS.max, 'Max Ancien', {
        status: 'deactivated',
        signInProviders: ['gitlab'],
        lastSignInAt: '2026-10-01T09:00:00.000Z',
      }),
    ],
    requests: [],
    sessionRefs: ['ref-1', 'ref-2'],
    conflictOnDeactivate: false,
    mailSent: true,
    pendingRequest: true,
    requestMatchesAccount: false,
    assistantIds: ['00000000-0000-7000-8000-0000000000a1'],
    ...over,
  }

  // Seules les routes de l'API sont interceptées : les modules `src/services/api/...` de Vite passent.
  await page.route(
    (url: URL) => url.pathname.startsWith('/api/'),
    async (route: Route) => {
      const request: Request = route.request()
      const url: URL = new URL(request.url())
      const path: string = url.pathname.replace('/api', '')
      const method: string = request.method()
      state.requests.push(request)

      if (path === '/auth/me') {
        return json(route, {
          id: IDS.self,
          email: 'ada.admin@example.com',
          displayName: 'Ada Admin',
          isInstanceAdmin: true,
          instancePermissions: keysValidInScope('instance'),
          signInMethod: 'local',
        })
      }
      if (method === 'GET' && path === '/admin/users') {
        const status: string | null = url.searchParams.get('status')
        const q: string = (url.searchParams.get('q') ?? '').toLowerCase()
        const users: MockUser[] = state.users.filter(
          (u: MockUser) =>
            (status === null || u.status === status) &&
            (q === '' || u.displayName.toLowerCase().includes(q) || u.email.includes(q)),
        )
        const count = (s: string): number =>
          state.users.filter((u: MockUser) => u.status === s).length

        return json(route, {
          users,
          counts: {
            invited: count('invited'),
            active: count('active'),
            deactivated: count('deactivated'),
          },
        })
      }
      const detail: RegExpMatchArray | null = path.match(/^\/admin\/users\/([^/]+)$/)
      if (method === 'GET' && detail) {
        const found: MockUser | undefined = state.users.find((u: MockUser) => u.id === detail[1])
        const live: unknown[] = sessions().filter((s) =>
          state.sessionRefs.includes((s as { ref: string }).ref),
        )

        return found
          ? json(route, {
              user: found,
              factors: {
                passwordSet: true,
                totpEnrolled: true,
                passkeyCount: 0,
                recoveryCodesLeft: 7,
              },
              sessions: live,
            })
          : json(route, {}, 404)
      }
      const assistants: RegExpMatchArray | null = path.match(
        /^\/admin\/users\/([^/]+)\/assistants(?:\/([^/]+))?$/,
      )
      if (assistants && method === 'GET') {
        const ids: string[] = assistants[1] === IDS.sam ? state.assistantIds : []

        return json(route, { connections: ids.map((id: string) => ({ id, ...ASSISTANT })) })
      }
      if (assistants && method === 'DELETE') {
        state.assistantIds = state.assistantIds.filter((id: string) => id !== assistants[2])

        return route.fulfill({ status: 204 })
      }
      const revoke: RegExpMatchArray | null = path.match(
        /^\/admin\/users\/[^/]+\/sessions\/([^/]+)$/,
      )
      if (method === 'DELETE' && revoke) {
        state.sessionRefs = state.sessionRefs.filter((ref: string) => ref !== revoke[1])

        return route.fulfill({ status: 204 })
      }
      const deactivate: RegExpMatchArray | null = path.match(
        /^\/admin\/users\/([^/]+)\/deactivate$/,
      )
      if (method === 'POST' && deactivate) {
        if (state.conflictOnDeactivate) {
          return json(route, { statusCode: 409, message: 'Action impossible dans cet etat.' }, 409)
        }
        const found: MockUser | undefined = state.users.find(
          (u: MockUser) => u.id === deactivate[1],
        )
        if (found) {
          found.status = 'deactivated'
        }

        return json(route, found)
      }
      if (method === 'POST' && path === '/admin/invitations') {
        return json(
          route,
          {
            id: 'inv-new',
            userId: 'user-new',
            link: 'https://app.example.com/invitation/Zx9Qe7',
            expiresAt: minutesAgo(-4320),
            mailSent: state.mailSent,
          },
          201,
        )
      }
      if (method === 'GET' && path === '/admin/access-requests') {
        return json(route, {
          requests: [
            ...(state.pendingRequest
              ? [
                  {
                    id: IDS.request,
                    provider: 'gitlab',
                    email: 'lou.demande@example.com',
                    name: 'Lou Demande',
                    username: 'loudemande',
                    status: 'pending',
                    createdAt: minutesAgo(30),
                    decidedAt: null,
                    decidedBy: null,
                    existingAccount: state.requestMatchesAccount
                      ? { id: IDS.sam, displayName: 'Sam Durand', status: 'active', linkable: true }
                      : null,
                  },
                ]
              : [
                  {
                    id: IDS.request,
                    provider: 'gitlab',
                    email: 'lou.demande@example.com',
                    name: 'Lou Demande',
                    username: 'loudemande',
                    status: 'approved',
                    createdAt: minutesAgo(30),
                    decidedAt: minutesAgo(1),
                    decidedBy: { id: IDS.self, displayName: 'Ada Admin' },
                  },
                ]),
            {
              id: 'old',
              provider: 'gitlab',
              email: 'eli.ancien@example.com',
              name: 'Eli Ancien',
              username: null,
              status: 'refused',
              createdAt: '2026-11-01T09:00:00.000Z',
              decidedAt: '2026-11-02T09:00:00.000Z',
              decidedBy: { id: IDS.self, displayName: 'Ada Admin' },
            },
          ],
        })
      }
      if (method === 'POST' && path === `/admin/access-requests/${IDS.request}/approve`) {
        state.pendingRequest = false

        return json(route, { id: IDS.request, status: 'approved' })
      }
      if (method === 'GET' && path === '/admin/audit-events') {
        return json(
          route,
          auditPage(url.searchParams.get('cursor'), url.searchParams.get('category')),
        )
      }

      return json(route, {}, 404)
    },
  )

  return state
}
