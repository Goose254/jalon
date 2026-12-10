import type { Page, Route } from '@playwright/test'

import { PEOPLE } from '@tests/e2e/support/ticketsData'

export type MockNotification = {
  id: string
  kind: 'assigned' | 'mentioned' | 'comment' | 'status_changed'
  issue: { key: string; title: string; projectId: string; number: number }
  actor: { id: string; displayName: string; kind?: 'person' | 'service_account' } | null
  source?: {
    system: 'gitlab'
    toStatus: string
    mergeRequest: { iid: number; title: string; repository: string }
  }
  createdAt: string
  read: boolean
}

export type MockPageNotification = {
  id: string
  kind: 'mentioned'
  page: { id: string; title: string; spaceId: string; spaceKey: string }
  actor: { id: string; displayName: string; kind?: 'person' | 'service_account' } | null
  createdAt: string
  read: boolean
}

/** Ce que le faux serveur de notifications retient. */
export type NotificationsApiState = {
  notifications: MockNotification[]
  /** Mentions de page, l'autre source de la cloche */
  pageNotifications: MockPageNotification[]
  preferences: { kinds: Record<string, { inApp: boolean; email: boolean }>; digest: boolean }
  /** Requêtes reçues, par `MÉTHODE /chemin` */
  calls: Record<string, number>
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
}

const ALPHA = '10000000-0000-4000-8000-000000000001'

/** Notifications de départ : une assignation et un commentaire non lus, une mention lue. */
export const seedNotifications = (): MockNotification[] => [
  {
    id: 'n0000000-0000-4000-8000-000000000001',
    kind: 'assigned',
    issue: { key: 'ALP-2', title: 'Page de connexion', projectId: ALPHA, number: 2 },
    actor: PEOPLE.sam,
    createdAt: new Date(Date.now() - 12 * 60_000).toISOString(),
    read: false,
  },
  {
    id: 'n0000000-0000-4000-8000-000000000002',
    kind: 'comment',
    issue: { key: 'ALP-4', title: "Erreur 500 à l'export", projectId: ALPHA, number: 4 },
    actor: PEOPLE.sam,
    createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    read: false,
  },
  {
    id: 'n0000000-0000-4000-8000-000000000003',
    kind: 'mentioned',
    issue: { key: 'ALP-1', title: "Refonte de l'accueil", projectId: ALPHA, number: 1 },
    actor: PEOPLE.lea,
    createdAt: '2026-11-10T09:00:00.000Z',
    read: true,
  },
]

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Installe un faux serveur de notifications et de préférences de courriel. */
export const installNotificationsApi = async (
  page: Page,
  over: Partial<NotificationsApiState> = {},
): Promise<NotificationsApiState> => {
  const state: NotificationsApiState = {
    notifications: seedNotifications(),
    pageNotifications: [],
    preferences: {
      kinds: {
        assigned: { inApp: true, email: true },
        mentioned: { inApp: true, email: true },
        comment: { inApp: true, email: false },
        status_changed: { inApp: true, email: false },
        page_mentioned: { inApp: true, email: true },
        automation: { inApp: true, email: true },
      },
      digest: false,
    },
    calls: {},
    sent: {},
    ...over,
  }

  await page.route(
    (url: URL) =>
      /^\/api\/(notifications|page-notifications|account\/notifications)/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.replace('/api', '')
      const key = `${request.method()} ${path}`
      state.calls[key] = (state.calls[key] ?? 0) + 1
      const raw = request.postData()
      if (raw !== null) {
        ;(state.sent[key] ??= []).push(JSON.parse(raw))
      }

      if (path === '/account/notifications') {
        if (request.method() === 'PATCH') {
          Object.assign(state.preferences, JSON.parse(raw ?? '{}'))
        }

        return json(route, state.preferences)
      }
      if (path === '/page-notifications') {
        return json(route, {
          notifications: state.pageNotifications,
          nextCursor: null,
          unreadCount: state.pageNotifications.filter((n) => !n.read).length,
        })
      }
      if (path === '/page-notifications/read-all') {
        state.pageNotifications.forEach((n) => (n.read = true))

        return json(route, { marked: 1 })
      }
      const pageRead = /^\/page-notifications\/([^/]+)\/read$/.exec(path)
      if (pageRead) {
        const target = state.pageNotifications.find((n) => n.id === pageRead[1])
        if (target !== undefined) {
          target.read = true
        }

        return route.fulfill({ status: 204 })
      }
      if (path === '/notifications/unread-count') {
        return json(route, { count: state.notifications.filter((n) => !n.read).length })
      }
      if (path === '/notifications/read-all') {
        const marked = state.notifications.filter((n) => !n.read).length
        state.notifications.forEach((n) => (n.read = true))

        return json(route, { marked })
      }
      const read = /^\/notifications\/([^/]+)\/read$/.exec(path)
      if (read) {
        const target = state.notifications.find((n) => n.id === read[1])
        if (target === undefined) {
          return json(route, { statusCode: 404, message: 'Not Found' }, 404)
        }
        target.read = true

        return route.fulfill({ status: 204 })
      }
      const limit = Number(url.searchParams.get('limit') ?? 30)
      const start = Number(url.searchParams.get('cursor') ?? 0)
      const page = state.notifications.slice(start, start + limit)

      return json(route, {
        notifications: page,
        nextCursor: state.notifications.length > start + limit ? String(start + limit) : null,
      })
    },
  )

  return state
}
