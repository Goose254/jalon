import type { Page, Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'

const ALPHA = PROJECT_IDS.alpha

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const status = (id: string, name: string, category: 'todo' | 'in_progress' | 'done') => ({
  id,
  name,
  category,
})

const alpha = { projectId: ALPHA, projectKey: 'ALP', projectName: 'Refonte du portail' }

/** L'accueil d'une personne qui a de quoi faire : un ticket en retard, un à venir, un suivi, un sprint, des pages. */
export const FULL_HOME = {
  since: '2026-11-30T08:00:00.000Z',
  assigned: {
    total: 3,
    issues: [
      {
        id: 'i3',
        key: 'ALP-3',
        number: 3,
        title: 'Documentation',
        priority: 'high',
        status: status('s1', 'À faire', 'todo'),
        dueDate: '2020-01-15',
        overdue: true,
        ...alpha,
      },
      {
        id: 'i4',
        key: 'ALP-4',
        number: 4,
        title: "Erreur à l'export",
        priority: 'medium',
        status: status('s2', 'En cours', 'in_progress'),
        dueDate: '2099-01-15',
        overdue: false,
        ...alpha,
      },
      {
        id: 'i7',
        key: 'BET-7',
        number: 7,
        title: 'Écran de démarrage',
        priority: 'low',
        status: status('s1', 'À faire', 'todo'),
        dueDate: null,
        overdue: false,
        projectId: PROJECT_IDS.beta,
        projectKey: 'BET',
        projectName: 'Application mobile',
      },
    ],
  },
  notifications: {
    unread: 2,
    pageMentions: 1,
    items: [
      {
        id: 'n1',
        kind: 'assigned',
        issue: { key: 'ALP-3', title: 'Documentation', projectId: ALPHA, number: 3 },
        actor: { id: 'u2', displayName: 'Sam Support' },
        createdAt: '2026-12-01T09:00:00.000Z',
        read: false,
      },
    ],
  },
  watched: {
    total: 1,
    issues: [
      {
        id: 'i1',
        key: 'ALP-1',
        number: 1,
        title: 'Maquette du portail',
        status: status('s2', 'En cours', 'in_progress'),
        changedAt: '2026-12-01T10:00:00.000Z',
        changedBy: { id: 'u2', displayName: 'Sam Support' },
        field: 'status',
        ...alpha,
      },
    ],
  },
  sprints: [
    {
      id: 'sp1',
      name: 'Sprint 7',
      startDate: '2026-11-30',
      endDate: '2026-12-11',
      totals: { issues: 4, points: 13, doneIssues: 1, donePoints: 3 },
      ...alpha,
    },
  ],
  pages: {
    edited: [
      {
        id: 'pg1',
        title: 'Notes de conception',
        spaceId: 'sp',
        spaceKey: 'ALP',
        spaceName: 'Refonte du portail',
        updatedAt: '2026-11-30T15:00:00.000Z',
      },
    ],
    starred: [{ id: 'pg2', title: "Guide d'accueil", spaceId: 'sp', spaceKey: 'ALP' }],
  },
  recents: [
    {
      kind: 'issue',
      viewedAt: '2026-12-01T11:00:00.000Z',
      id: 'i4',
      key: 'ALP-4',
      number: 4,
      title: "Erreur à l'export",
      status: status('s2', 'En cours', 'in_progress'),
      ...alpha,
    },
    {
      kind: 'page',
      viewedAt: '2026-12-01T10:30:00.000Z',
      id: 'pg1',
      title: 'Notes de conception',
      spaceId: 'sp',
      spaceKey: 'ALP',
    },
  ],
}

/** L'accueil d'une personne qui arrive : rien d'assigné, rien de suivi, rien d'ouvert. */
export const EMPTY_HOME = {
  since: null,
  assigned: { total: 0, issues: [] },
  notifications: { unread: 0, pageMentions: 0, items: [] },
  watched: { total: 0, issues: [] },
  sprints: [],
  pages: { edited: [], starred: [] },
  recents: [],
}

const event = (
  id: string,
  kind: string,
  at: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id,
  kind,
  at,
  actor: { id: 'u2', displayName: 'Sam Support' },
  project: { id: ALPHA, key: 'ALP', name: 'Refonte du portail' },
  issue: null,
  page: null,
  detail: { from: null, to: null, name: null, excerpt: null },
  ...over,
})

/** Les événements du flux, du plus récent au plus ancien, servis deux pages de trois. */
export const FEED = [
  event('ic:1', 'status_changed', '2026-12-01T10:00:00.000Z', {
    issue: { key: 'ALP-1', number: 1, title: 'Maquette du portail' },
    detail: { from: 'À faire', to: 'En cours', name: null, excerpt: null },
  }),
  event('cm:1', 'comment_added', '2026-12-01T09:30:00.000Z', {
    issue: { key: 'ALP-3', number: 3, title: 'Documentation' },
    detail: { from: null, to: null, name: null, excerpt: 'Je regarde ça demain matin.' },
  }),
  event('ss:1', 'sprint_started', '2026-12-01T08:00:00.000Z', {
    actor: null,
    detail: { from: null, to: null, name: 'Sprint 7', excerpt: null },
  }),
  event('pc:1', 'page_created', '2026-11-30T15:00:00.000Z', {
    page: { id: 'pg1', title: 'Notes de conception', spaceKey: 'ALP' },
  }),
  event('vr:1', 'version_released', '2026-11-29T12:00:00.000Z', {
    actor: null,
    detail: { from: null, to: null, name: '1.0', excerpt: null },
  }),
  event('ic:2', 'issue_created', '2026-11-28T09:00:00.000Z', {
    issue: { key: 'ALP-4', number: 4, title: "Erreur à l'export" },
  }),
]

export type OverviewApiState = {
  home: typeof FULL_HOME | typeof EMPTY_HOME
  feed: Record<string, unknown>[]
  pageSize: number
  /** Requêtes reçues par chemin et requête, pour constater les filtres et les curseurs */
  seen: string[]
  recents: unknown[]
  search: unknown[]
  recorded: unknown[]
}

/** Faux serveur de l'accueil, du flux d'activité, des consultations récentes et de la recherche. */
export const installOverviewApi = async (
  page: Page,
  over: Partial<OverviewApiState> = {},
): Promise<OverviewApiState> => {
  const state: OverviewApiState = {
    home: FULL_HOME,
    feed: FEED,
    pageSize: 3,
    seen: [],
    recents: FULL_HOME.recents,
    search: [],
    recorded: [],
    ...over,
  }

  await page.route(
    (url: URL) =>
      /^\/api\/(home|activity|recents|search)$/.test(url.pathname) ||
      /^\/api\/projects\/[^/]+\/activity$/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.replace('/api', '')
      state.seen.push(`${request.method()} ${path}${url.search}`)
      if (path === '/home') {
        return json(route, state.home)
      }
      if (path === '/recents') {
        if (request.method() === 'POST') {
          state.recorded.push(JSON.parse(request.postData() ?? '{}'))

          return route.fulfill({ status: 204 })
        }

        return json(route, { items: state.recents })
      }
      if (path === '/search') {
        return json(route, { results: state.search })
      }
      // Flux : filtré par genre et par personne, par pages de `pageSize` à curseur numérique.
      const kinds = url.searchParams.getAll('kind')
      const actor = url.searchParams.get('actor')
      const rows = state.feed.filter(
        (entry) =>
          (kinds.length === 0 || kinds.includes(String(entry['kind']))) &&
          (actor === null || (entry['actor'] as { id: string } | null)?.id === actor),
      )
      const start = Number(url.searchParams.get('cursor') ?? 0)
      const next = start + state.pageSize

      return json(route, {
        events: rows.slice(start, next),
        nextCursor: next < rows.length ? String(next) : null,
      })
    },
  )

  return state
}

const days = (from: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(`${from}T00:00:00.000Z`) + index * 86_400_000).toISOString().slice(0, 10),
  )

const SPRINT_DAYS = days('2026-11-02', 5)

/** Le burndown de la main : engagé 11, terminé 8, reste 8, deux changements de portée (voir les tests de l'API). */
export const BURNDOWN = {
  sprint: {
    id: 'sp1',
    name: 'Sprint 1',
    state: 'closed',
    startDate: '2026-11-02',
    endDate: '2026-11-06',
  },
  metric: 'points',
  committed: 11,
  days: SPRINT_DAYS.map((date, index) => ({
    date,
    scope: [11, 11, 19, 16, 16][index],
    done: [0, 0, 5, 8, 8][index],
    remaining: [11, 11, 14, 8, 8][index],
    ideal: [11, 8.3, 5.5, 2.8, 0][index],
  })),
  changes: [
    { date: '2026-11-03', added: 0, removed: 1, addedWeight: 0, removedWeight: 2, estimate: 2 },
    { date: '2026-11-04', added: 1, removed: 0, addedWeight: 8, removedWeight: 0, estimate: 0 },
    { date: '2026-11-05', added: 0, removed: 0, addedWeight: 0, removedWeight: 0, estimate: -3 },
  ],
  truncated: false,
}

export const VELOCITY = {
  sprints: [
    {
      id: 'sp1',
      name: 'Sprint 1',
      completedAt: '2026-11-06T17:00:00.000Z',
      committed: { issues: 4, points: 11 },
      completed: { issues: 2, points: 8 },
    },
    {
      id: 'sp2',
      name: 'Sprint 2',
      completedAt: '2026-11-13T17:00:00.000Z',
      committed: { issues: 2, points: 10 },
      completed: { issues: 1, points: 8 },
    },
  ],
  average: { committedPoints: 10.5, completedPoints: 8 },
}

export const FLOW = {
  from: '2026-11-02',
  to: '2026-11-05',
  group: 'category',
  series: [
    { key: 'todo', name: 'todo', category: 'todo' },
    { key: 'in_progress', name: 'in_progress', category: 'in_progress' },
    { key: 'done', name: 'done', category: 'done' },
  ],
  days: [
    { date: '2026-11-02', counts: [2, 0, 0], total: 2 },
    { date: '2026-11-03', counts: [2, 1, 0], total: 3 },
    { date: '2026-11-04', counts: [1, 2, 0], total: 3 },
    { date: '2026-11-05', counts: [1, 1, 1], total: 3 },
  ],
}

export const CYCLE = {
  from: '2026-08-04',
  to: '2026-11-01',
  truncated: false,
  stats: { count: 5, median: 2, p85: 10, min: 0.5, max: 10 },
  points: [
    { key: 'ALP-1', title: 'Un', finishedAt: '2026-10-02T00:00:00.000Z', days: 1 },
    { key: 'ALP-2', title: 'Deux', finishedAt: '2026-10-03T00:00:00.000Z', days: 2 },
    { key: 'ALP-3', title: 'Trois', finishedAt: '2026-10-04T00:00:00.000Z', days: 3 },
    { key: 'ALP-4', title: 'Quatre', finishedAt: '2026-10-11T00:00:00.000Z', days: 10 },
    { key: 'ALP-5', title: 'Cinq', finishedAt: '2026-10-04T00:00:00.000Z', days: 0.5 },
  ],
  distribution: [
    { from: 0, to: 1, count: 2 },
    { from: 1, to: 2, count: 1 },
    { from: 2, to: 3, count: 1 },
    { from: 3, to: 4, count: 0 },
    { from: 10, to: 11, count: 1 },
  ],
  withoutStart: 1,
}

export const VERSION_REPORT = {
  version: { id: 'v1', name: '1.0', state: 'released', startDate: '2026-11-02', releaseDate: null },
  metric: 'points',
  from: '2026-11-02',
  to: '2026-11-05',
  clipped: false,
  days: days('2026-11-02', 4).map((date, index) => ({
    date,
    scope: [7, 10, 10, 8][index],
    done: [0, 0, 5, 5][index],
    remaining: [7, 10, 5, 3][index],
    ideal: null,
  })),
  changes: [],
  remaining: [{ key: 'ALP-2', number: 2, title: 'Q', status: 'À faire', points: 3 }],
  remainingTotal: 1,
  truncated: false,
}

export type ReportsApiState = {
  available: boolean
  hasIssues: boolean
  sprints: {
    id: string
    name: string
    state: string
    startedAt: string | null
    completedAt: string | null
  }[]
  versions: { id: string; name: string; state: string }[]
  velocity: typeof VELOCITY | { sprints: []; average: null }
  cycle:
    | typeof CYCLE
    | (Omit<typeof CYCLE, 'stats' | 'points' | 'distribution'> & {
        stats: Record<string, number | null>
        points: []
        distribution: []
      })
  seen: string[]
}

/** Faux serveur des rapports d'un projet ; `over` retire des données pour tester l'absence. */
export const installReportsApi = async (
  page: Page,
  over: Partial<ReportsApiState> = {},
): Promise<ReportsApiState> => {
  const state: ReportsApiState = {
    available: true,
    hasIssues: true,
    sprints: [
      {
        id: 'sp1',
        name: 'Sprint 1',
        state: 'closed',
        startedAt: '2026-11-02T09:00:00.000Z',
        completedAt: '2026-11-06T17:00:00.000Z',
      },
    ],
    versions: [{ id: 'v1', name: '1.0', state: 'released' }],
    velocity: VELOCITY,
    cycle: CYCLE,
    seen: [],
    ...over,
  }

  await page.route(
    (url: URL) => new RegExp(`^/api/projects/${ALPHA}/reports(/|$)`).test(url.pathname),
    async (route: Route) => {
      const url = new URL(route.request().url())
      const rel = url.pathname.replace(`/api/projects/${ALPHA}/reports`, '')
      state.seen.push(`${rel}${url.search}`)
      if (rel === '' || rel === '/') {
        return json(route, {
          available: state.available,
          hasIssues: state.hasIssues,
          sprints: state.sprints,
          versions: state.versions,
        })
      }
      if (rel === '/burndown') {
        const issues = url.searchParams.get('metric') === 'issues'

        return json(route, {
          ...BURNDOWN,
          metric: issues ? 'issues' : 'points',
          committed: issues ? 4 : 11,
          days: BURNDOWN.days.map((day, index) =>
            issues
              ? {
                  ...day,
                  scope: [4, 3, 4, 4, 4][index],
                  done: [0, 0, 1, 2, 2][index],
                  remaining: [4, 3, 3, 2, 2][index],
                  ideal: [4, 3, 2, 1, 0][index],
                }
              : day,
          ),
        })
      }
      if (rel === '/velocity') {
        return json(route, state.velocity)
      }
      if (rel === '/cumulative-flow') {
        return json(route, FLOW)
      }
      if (rel === '/cycle-time') {
        return json(route, state.cycle)
      }
      if (rel.startsWith('/versions/')) {
        return json(route, VERSION_REPORT)
      }

      return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
    },
  )

  return state
}
