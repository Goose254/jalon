/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import {
  issue,
  PEOPLE,
  statusRef,
  STATUS_IDS,
  typeRef,
  TYPE_IDS,
  type MockIssue,
} from '@tests/e2e/support/ticketsData'

export type MockVersion = {
  id: string
  name: string
  description: string
  startDate: string | null
  releaseDate: string | null
  state: 'unreleased' | 'released' | 'archived'
  releasedAt: string | null
}

export type MockEpic = {
  id: string
  key: string
  number: number
  title: string
  /** Couleur de la pastille ; nulle pour la pastille cernée */
  epicColor: string | null
  version: number
  status: { id: string; name: string; category: 'todo' | 'in_progress' | 'done' }
  assignee: { id: string; displayName: string } | null
  startDate: string | null
  dueDate: string | null
  /** Enfants de l'epic : seuls leurs statuts et leurs points comptent pour l'avancement */
  children: { category: 'todo' | 'in_progress' | 'done'; points: number | null }[]
}

/** Ce que le faux serveur des versions, des epics et de la feuille de route retient. */
export type ReleasesApiState = {
  versions: MockVersion[]
  /** Tickets de chaque version, par identifiant de version */
  versionIssues: Record<string, MockIssue[]>
  epics: MockEpic[]
  sprints: { id: string; name: string; state: 'planned' | 'active' | 'closed' }[]
  /** Un lien GitLab actif crée la release à la publication : ce que le résumé de livraison annonce */
  gitlabReleaseSync: boolean
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
}

export const VERSION_IDS = {
  next: 'a0000000-0000-4000-8000-000000000001',
  later: 'a0000000-0000-4000-8000-000000000002',
  shipped: 'a0000000-0000-4000-8000-000000000003',
  old: 'a0000000-0000-4000-8000-000000000004',
}

export const SPRINT_IDS = {
  active: 'b0000000-0000-4000-8000-000000000001',
  planned: 'b0000000-0000-4000-8000-000000000002',
  closed: 'b0000000-0000-4000-8000-000000000003',
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const refuse = (route: Route, status: number, reason?: string): Promise<void> =>
  json(
    route,
    { statusCode: status, message: 'Refus', ...(reason === undefined ? {} : { reason }) },
    status,
  )

const version = (
  id: string,
  name: string,
  state: MockVersion['state'],
  over: Partial<MockVersion> = {},
): MockVersion => ({
  id,
  name,
  description: '',
  startDate: null,
  releaseDate: null,
  state,
  releasedAt: null,
  ...over,
})

const planned = (
  number: number,
  title: string,
  statusId: string,
  points: number | null,
  type: string = TYPE_IDS.story,
): MockIssue =>
  issue(PROJECT_IDS.alpha, `ALP-${number}`, number, title, {
    type: typeRef(type),
    status: statusRef(statusId),
    points,
    assignee: PEOPLE.sam,
  })

/** Données de départ : deux versions à venir (dont une avec des tickets non terminés), une publiée, une archivée, trois epics. */
export const seedReleases = (): ReleasesApiState => ({
  gitlabReleaseSync: false,
  versions: [
    version(VERSION_IDS.next, '1.1', 'unreleased', {
      description: 'Connexion et accueil.',
      startDate: '2026-11-02',
      releaseDate: '2026-12-03',
    }),
    version(VERSION_IDS.later, '1.2', 'unreleased', { releaseDate: '2027-02-15' }),
    version(VERSION_IDS.shipped, '1.0', 'released', {
      startDate: '2026-09-01',
      releaseDate: '2026-10-03',
      releasedAt: '2026-10-03T21:30:00.000Z',
    }),
    version(VERSION_IDS.old, '0.9', 'archived', { releaseDate: '2026-06-10' }),
  ],
  versionIssues: {
    [VERSION_IDS.next]: [
      planned(11, 'Page de connexion', STATUS_IDS.done, 3),
      planned(12, 'Mot de passe oublié', STATUS_IDS.doing, 5),
      planned(13, "Erreur 500 à l'export", STATUS_IDS.todo, null, TYPE_IDS.bug),
    ],
    [VERSION_IDS.later]: [],
    [VERSION_IDS.shipped]: [planned(14, 'Première version', STATUS_IDS.done, 2)],
    [VERSION_IDS.old]: [],
  },
  epics: [
    {
      id: '80000000-0000-4000-8000-000000000001',
      key: 'ALP-1',
      number: 1,
      title: "Refonte de l'accueil",
      epicColor: null,
      version: 1,
      status: { id: STATUS_IDS.doing, name: 'En cours', category: 'in_progress' },
      assignee: PEOPLE.sam,
      startDate: '2026-10-05',
      dueDate: '2026-12-18',
      children: [
        { category: 'done', points: 3 },
        { category: 'in_progress', points: 5 },
        { category: 'todo', points: 8 },
        { category: 'todo', points: null },
      ],
    },
    {
      id: '80000000-0000-4000-8000-000000000020',
      key: 'ALP-20',
      number: 20,
      title: 'Migration des données',
      epicColor: 'info',
      version: 1,
      status: { id: STATUS_IDS.todo, name: 'À faire', category: 'todo' },
      assignee: null,
      startDate: null,
      dueDate: '2027-01-29',
      children: [],
    },
    {
      id: '80000000-0000-4000-8000-000000000021',
      key: 'ALP-21',
      number: 21,
      title: 'Documentation',
      epicColor: null,
      version: 1,
      status: { id: STATUS_IDS.todo, name: 'À faire', category: 'todo' },
      assignee: null,
      startDate: null,
      dueDate: null,
      children: [],
    },
  ],
  sprints: [
    { id: SPRINT_IDS.active, name: 'Sprint 4', state: 'active' },
    { id: SPRINT_IDS.planned, name: 'Sprint 5', state: 'planned' },
    { id: SPRINT_IDS.closed, name: 'Sprint 3', state: 'closed' },
  ],
  sent: {},
})

const totals = (issues: MockIssue[]) => ({
  issues: issues.length,
  points: issues.reduce((sum, item) => sum + (item.points ?? 0), 0),
  doneIssues: issues.filter((item) => item.status.category === 'done').length,
  donePoints: issues
    .filter((item) => item.status.category === 'done')
    .reduce((sum, item) => sum + (item.points ?? 0), 0),
})

/** Installe un faux serveur des versions, des epics, de la feuille de route et des sprints d'un projet. */
export const installReleasesApi = async (
  page: Page,
  over: Partial<ReleasesApiState> = {},
): Promise<ReleasesApiState> => {
  const state: ReleasesApiState = { ...seedReleases(), ...over }
  let counter = 500
  const view = (found: MockVersion) => ({
    ...found,
    totals: totals(state.versionIssues[found.id] ?? []),
  })
  const epicView = (epic: MockEpic) => {
    const { children, ...rest } = epic
    const count = (category: string) => children.filter((c) => c.category === category).length

    return {
      ...rest,
      progress: {
        total: children.length,
        todo: count('todo'),
        inProgress: count('in_progress'),
        done: count('done'),
        points: {
          total: children.reduce((sum, c) => sum + (c.points ?? 0), 0),
          done: children
            .filter((c) => c.category === 'done')
            .reduce((sum, c) => sum + (c.points ?? 0), 0),
        },
      },
    }
  }

  await page.route(
    (url: URL) => /^\/api\/projects\/[^/]+\/(versions|epics|roadmap|sprints)/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      if (method !== 'GET') {
        ;(state.sent[`${method} ${path}`] ??= []).push(body ?? {})
      }
      const match =
        /^\/projects\/([^/]+)\/(versions|epics|roadmap|sprints)(?:\/([^/]+))?(?:\/([a-z]+))?$/.exec(
          path,
        )
      if (!match || match[1] !== PROJECT_IDS.alpha) {
        return refuse(route, 404)
      }
      const [, , area, id, action] = match

      if (area === 'sprints') {
        return json(route, { enabled: true, sprints: state.sprints })
      }
      if (area === 'epics') {
        return json(route, {
          epics: state.epics.map(epicView),
          total: state.epics.length,
          beyond: 0,
        })
      }
      if (area === 'roadmap') {
        return json(route, {
          epics: state.epics.map(epicView),
          total: state.epics.length,
          beyond: 0,
          versions: state.versions.filter((v) => v.state !== 'archived').map(view),
        })
      }

      if (id === undefined) {
        if (method === 'POST') {
          if (
            state.versions.some((v) => v.name.toLowerCase() === String(body!['name']).toLowerCase())
          ) {
            return refuse(route, 409, 'name_taken')
          }
          const created = version(
            `a0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
            body!['name'],
            'unreleased',
            {
              description: body!['description'] ?? '',
              startDate: body!['startDate'] ?? null,
              releaseDate: body!['releaseDate'] ?? null,
            },
          )
          state.versions.push(created)
          state.versionIssues[created.id] = []

          return json(route, view(created), 201)
        }

        return json(route, { versions: state.versions.map(view) })
      }

      const found = state.versions.find((v) => v.id === id)
      if (found === undefined) {
        return refuse(route, 404)
      }
      const issues = (state.versionIssues[found.id] ??= [])

      if (action === 'issues') {
        const start = Number(url.searchParams.get('cursor') ?? 0)
        const limit = Number(url.searchParams.get('limit') ?? 50)
        const slice = issues.slice(start, start + limit)

        return json(route, {
          issues: slice,
          total: issues.length,
          nextCursor: issues.length > start + limit ? String(start + limit) : null,
        })
      }
      if (action === 'summary') {
        const groups = [...new Set(issues.map((item) => item.type.id))].map((typeId) => {
          const own = issues.filter((item) => item.type.id === typeId)

          return {
            type: typeRef(typeId),
            total: own.length,
            points: own.reduce((sum, item) => sum + (item.points ?? 0), 0),
            beyond: 0,
            issues: own.map((item) => ({
              id: item.id,
              key: item.key,
              number: item.number,
              title: item.title,
              points: item.points,
              status: item.status,
            })),
          }
        })

        return json(route, {
          version: view(found),
          gitlabReleaseSync: state.gitlabReleaseSync,
          groups,
        })
      }
      if (action === 'release') {
        if (found.state !== 'unreleased') {
          return refuse(route, 409, 'version_state')
        }
        const open = issues.filter((item) => item.status.category !== 'done')
        const treatment = body!['unfinished']
        if (open.length > 0 && treatment === undefined) {
          return refuse(route, 409, 'unfinished_tickets')
        }
        if (treatment === 'move') {
          const target = state.versions.find((v) => v.id === body!['moveToVersionId'])
          if (target === undefined || target.state !== 'unreleased') {
            return refuse(route, 409, 'version_state')
          }
          state.versionIssues[target.id] = [...(state.versionIssues[target.id] ?? []), ...open]
        }
        if (treatment === 'move' || treatment === 'clear') {
          state.versionIssues[found.id] = issues.filter((item) => !open.includes(item))
        }
        found.state = 'released'
        found.releaseDate = body!['releaseDate'] ?? '2026-11-17'
        found.releasedAt = '2026-11-17T22:30:00.000Z'

        return json(route, view(found))
      }
      if (action === 'archive') {
        if (found.state === 'archived') {
          return refuse(route, 409, 'version_state')
        }
        found.state = 'archived'

        return json(route, view(found))
      }
      if (method === 'PATCH') {
        Object.assign(found, body)

        return json(route, view(found))
      }
      if (method === 'DELETE') {
        if (issues.length > 0) {
          return refuse(route, 409, 'version_in_use')
        }
        state.versions = state.versions.filter((v) => v !== found)

        return route.fulfill({ status: 204 })
      }

      return json(route, view(found))
    },
  )

  return state
}
