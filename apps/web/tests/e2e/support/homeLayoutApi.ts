import type { Page, Route } from '@playwright/test'

import { FULL_HOME } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'

type BlockRef = { type: string; filterId?: string }

export type MockHomeLayout = { v: 1; columns: [BlockRef[], BlockRef[]] }

/** Ce que le faux serveur de la disposition retient : la disposition enregistrée et les corps reçus. */
export type HomeLayoutApiState = {
  /** Disposition enregistrée ; nulle, celle d'origine. */
  layout: MockHomeLayout | null
  /** Corps reçus par PUT /api/home/layout */
  sent: unknown[]
  /** Le prochain enregistrement échoue en 500 */
  failNext: boolean
}

export const DEFAULT_LAYOUT: MockHomeLayout = {
  v: 1,
  columns: [
    [{ type: 'assigned' }, { type: 'activity' }],
    [
      { type: 'notifications' },
      { type: 'watched' },
      { type: 'sprints' },
      { type: 'pages' },
      { type: 'recents' },
    ],
  ],
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const alpha = { projectId: PROJECT_IDS.alpha, projectKey: 'ALP', projectName: 'Refonte du portail' }
const todo = { id: 'st1', name: 'À faire', category: 'todo' }

const day = (offset: number): string =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

/** Les échéances servies quand la disposition porte le bloc : un retard et une échéance proche. */
const DUE = {
  total: 3,
  until: day(7),
  issues: [
    {
      id: 'd1',
      key: 'ALP-3',
      number: 3,
      title: 'Documentation',
      priority: 'high',
      status: todo,
      dueDate: day(-2),
      overdue: true,
      ...alpha,
    },
    {
      id: 'd2',
      key: 'ALP-4',
      number: 4,
      title: "Erreur à l'export",
      priority: 'medium',
      status: todo,
      dueDate: day(3),
      overdue: false,
      ...alpha,
    },
  ],
}

/** Le bloc d'un filtre enregistré, évalué par le faux serveur. */
const filterBlock = (id: string, name: string, projectId: string | null) => ({
  id,
  name,
  projectId,
  query: { priority: ['high'] },
  total: 6,
  issues: [
    {
      id: 'f1',
      key: 'ALP-3',
      number: 3,
      title: 'Documentation',
      projectId: PROJECT_IDS.alpha,
      status: todo,
    },
    {
      id: 'f2',
      key: 'ALP-8',
      number: 8,
      title: 'Connexion lente',
      projectId: PROJECT_IDS.alpha,
      status: todo,
    },
  ],
})

/**
 * Faux serveur de l'accueil configurable, posé après `installOverviewApi` pour reprendre GET /api/home : l'accueil
 * complet avec la disposition retenue, les échéances quand elle les porte et les filtres qu'elle cite, nommés par
 * `filterNames`. PUT /api/home/layout retient la disposition, ou échoue une fois sur demande.
 */
export const installHomeLayoutApi = async (
  page: Page,
  filterNames: Record<string, string> = {},
  over: Partial<HomeLayoutApiState> = {},
): Promise<HomeLayoutApiState> => {
  const state: HomeLayoutApiState = { layout: null, sent: [], failNext: false, ...over }

  await page.route(
    (url: URL) => /^\/api\/home(\/layout)?$/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      if (request.method() === 'PUT') {
        const body = JSON.parse(request.postData() ?? '{}') as { layout: MockHomeLayout | null }
        state.sent.push(body)
        if (state.failNext) {
          state.failNext = false

          return json(route, { statusCode: 500 }, 500)
        }
        state.layout = body.layout

        return route.fulfill({ status: 204 })
      }
      const layout: MockHomeLayout = state.layout ?? DEFAULT_LAYOUT
      const refs: BlockRef[] = layout.columns.flat()

      return json(route, {
        ...FULL_HOME,
        layout,
        customised: state.layout !== null,
        due: refs.some((ref) => ref.type === 'due') ? DUE : null,
        filters: refs.flatMap((ref) =>
          ref.filterId !== undefined && filterNames[ref.filterId] !== undefined
            ? [filterBlock(ref.filterId, filterNames[ref.filterId] as string, PROJECT_IDS.alpha)]
            : [],
        ),
      })
    },
  )

  return state
}
