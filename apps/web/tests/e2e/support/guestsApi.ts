import type { Page, Route } from '@playwright/test'

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const doc = (...lines: string[]): unknown => ({
  type: 'doc',
  content: lines.map((text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
})

/** Routes que l'espace invité a le droit d'appeler : sa surface et le compte, rien d'autre. */
export const GUEST_ALLOWED: readonly RegExp[] = [
  /^\/api\/guest\//,
  /^\/api\/account\/security$/,
  /^\/api\/account\/password$/,
  /^\/api\/account\/totp\/(start|confirm)$/,
  /^\/api\/account\/recovery-codes\/regenerate$/,
  /^\/api\/account\/sessions(\/[^/]+|\/revoke-others)?$/,
  /^\/api\/auth\/logout$/,
]

/** Ce que l'espace invité simulé a reçu. */
export type GuestSpaceState = {
  /** Toutes les requêtes `/api`, « MÉTHODE /chemin » */
  requests: string[]
  /** Corps reçus, par « MÉTHODE /chemin » */
  sent: Record<string, unknown[]>
  language: 'fr' | 'en'
  emails: boolean
  /** Vrai après la déconnexion : toute route répond 401 */
  signedOut: boolean
  items: unknown[]
  comments: unknown[]
}

export const GUEST_TICKET = {
  shareId: 'share-ticket',
  level: 'comment',
  key: 'ALP-2',
  title: 'Page de connexion',
  description: doc(
    'Refaire la page de connexion pour le lancement.',
    '@Sam Durand relit ALP-1, voir page interne.',
  ),
  typeName: 'Story',
  statusName: 'En cours',
  statusCategory: 'in_progress',
  priority: 'high',
  dueDate: '2026-12-20',
  createdAt: '2026-11-02T09:00:00.000Z',
  updatedAt: '2026-12-10T09:00:00.000Z',
  projectName: 'Refonte du portail',
  assigneeName: 'Sam Durand',
}

const GUEST_PAGE = {
  shareId: 'share-page',
  title: 'Guide de lancement',
  content: doc('Le lancement se fait en trois étapes.', 'Écrire au support pour toute question.'),
  updatedAt: '2026-12-09T09:00:00.000Z',
  spaceName: 'Guide interne',
}

const SEED_ITEMS = (): unknown[] => [
  {
    shareId: GUEST_TICKET.shareId,
    kind: 'ticket',
    key: GUEST_TICKET.key,
    title: GUEST_TICKET.title,
    scopeName: GUEST_TICKET.projectName,
    level: 'comment',
    updatedAt: GUEST_TICKET.updatedAt,
  },
  {
    shareId: GUEST_PAGE.shareId,
    kind: 'page',
    key: null,
    title: GUEST_PAGE.title,
    scopeName: GUEST_PAGE.spaceName,
    level: 'read',
    updatedAt: GUEST_PAGE.updatedAt,
  },
]

const SEED_COMMENTS = (): unknown[] => [
  {
    id: 'c1',
    authorName: 'Sam Durand',
    from: 'team',
    own: false,
    body: doc('La maquette est prête, dites-nous ce que vous en pensez.'),
    createdAt: '2026-12-09T10:00:00.000Z',
  },
  {
    id: 'c2',
    authorName: 'Claire Externe',
    from: 'guest',
    own: true,
    body: doc('Merci, je regarde demain.'),
    createdAt: '2026-12-09T11:00:00.000Z',
  },
]

/**
 * Faux serveur d'une session d'invité : la surface de l'invité, la sécurité du compte et les sessions. Toute autre
 * route de l'API répond comme le vrai serveur à un invité (403 `guest_only`) et reste notée pour l'assertion.
 */
export const installGuestSpace = async (
  page: Page,
  over: Partial<GuestSpaceState> = {},
): Promise<GuestSpaceState> => {
  const state: GuestSpaceState = {
    requests: [],
    sent: {},
    language: 'fr',
    emails: true,
    signedOut: false,
    items: SEED_ITEMS(),
    comments: SEED_COMMENTS(),
    ...over,
  }

  await page.route(
    (url: URL) => url.pathname.startsWith('/api/'),
    async (route: Route) => {
      const request = route.request()
      const path: string = new URL(request.url()).pathname
      const key: string = `${request.method()} ${path}`
      state.requests.push(key)
      const raw: string | null = request.postData()
      if (raw !== null) {
        ;(state.sent[key] ??= []).push(JSON.parse(raw))
      }
      const me = () => ({
        kind: 'guest',
        displayName: 'Claire Externe',
        email: 'claire@example.test',
        language: state.language,
        emails: state.emails,
      })

      if (state.signedOut) return json(route, { statusCode: 401 }, 401)
      if (key === 'GET /api/guest/me') return json(route, me())
      if (key === 'PATCH /api/guest/me') {
        const change = JSON.parse(raw ?? '{}') as { language?: 'fr' | 'en'; emails?: boolean }
        state.language = change.language ?? state.language
        state.emails = change.emails ?? state.emails

        return json(route, me())
      }
      if (key === 'GET /api/guest/items') return json(route, { items: state.items })
      if (key === `GET /api/guest/tickets/${GUEST_TICKET.shareId}`) return json(route, GUEST_TICKET)
      if (key === `GET /api/guest/tickets/${GUEST_TICKET.shareId}/comments`) {
        return json(route, { comments: state.comments })
      }
      if (key === `POST /api/guest/tickets/${GUEST_TICKET.shareId}/comments`) {
        const { text } = JSON.parse(raw ?? '{}') as { text: string }
        const comment = {
          id: `c${state.comments.length + 1}`,
          authorName: 'Claire Externe',
          from: 'guest',
          own: true,
          body: doc(text),
          createdAt: '2026-12-14T09:00:00.000Z',
        }
        state.comments.push(comment)

        return json(route, comment, 201)
      }
      if (key === `GET /api/guest/pages/${GUEST_PAGE.shareId}`) return json(route, GUEST_PAGE)
      if (key === 'GET /api/account/security') {
        return json(route, {
          signInMethod: 'local',
          passwordPolicy: { minLength: 12, maxLength: 200 },
          passwordSet: true,
          totpEnrolled: true,
          passkeyCount: 0,
          recoveryCodesLeft: 8,
          signInMethods: { password: true, provider: false },
          recentAuthUntil: null,
        })
      }
      if (key === 'GET /api/account/sessions') {
        return json(route, {
          sessions: [
            {
              ref: 'r1',
              method: 'local',
              createdAt: '2026-12-14T08:00:00.000Z',
              userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
              ip: '203.0.113.24',
              lastSeenAt: new Date().toISOString(),
              current: true,
            },
          ],
        })
      }
      if (key === 'POST /api/auth/logout') {
        state.signedOut = true

        return route.fulfill({ status: 204 })
      }
      if (path.startsWith('/api/guest/')) return json(route, { statusCode: 404 }, 404)

      return json(route, { statusCode: 403, reason: 'guest_only' }, 403)
    },
  )

  return state
}

/** Requêtes de l'espace invité hors de la liste permise. */
export const outsideGuestSurface = (state: GuestSpaceState): string[] =>
  state.requests.filter(
    (request: string) =>
      !GUEST_ALLOWED.some((allowed: RegExp) => allowed.test(request.split(' ')[1] ?? '')),
  )
