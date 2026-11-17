/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { PEOPLE } from '@tests/e2e/support/ticketsData'

export type MockSavedFilter = {
  id: string
  name: string
  projectId: string | null
  query: Record<string, unknown>
  shared: boolean
  owner: { id: string; displayName: string }
  mine: boolean
  createdAt: string
  updatedAt: string
}

/** Ce que le faux serveur de filtres enregistrés retient et laisse échouer. */
export type FiltersApiState = {
  filters: MockSavedFilter[]
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** La prochaine création échoue en `filter_limit` */
  limitNext: boolean
  /** La prochaine création partagée échoue en 403 */
  forbidShare: boolean
  /** Permission de gérer les réglages du projet : sans elle, un filtre partagé d'un autre ne se modifie pas */
  canManage: boolean
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Filtre enregistré à soi ou d'une autre personne, pour les données de départ. */
export const savedFilter = (
  id: string,
  name: string,
  projectId: string | null,
  query: Record<string, unknown>,
  over: Partial<MockSavedFilter> = {},
): MockSavedFilter => ({
  id: `f0000000-0000-4000-8000-${id.padStart(12, '0')}`,
  name,
  projectId,
  query,
  shared: false,
  owner: PEOPLE.ada,
  mine: true,
  createdAt: '2026-11-15T09:00:00.000Z',
  updatedAt: '2026-11-15T09:00:00.000Z',
  ...over,
})

/** Installe un faux serveur de filtres enregistrés : liste filtrée par projet, création, renommage, mise à jour, suppression. */
export const installFiltersApi = async (
  page: Page,
  over: Partial<FiltersApiState> = {},
): Promise<FiltersApiState> => {
  const state: FiltersApiState = {
    filters: [],
    sent: {},
    limitNext: false,
    forbidShare: false,
    canManage: true,
    ...over,
  }
  let counter = 500

  await page.route(
    (url: URL) => /^\/api\/filters/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }

      if (path === '/filters' && method === 'GET') {
        const project = url.searchParams.get('project')
        const visible = state.filters.filter(
          (f) => project === null || f.projectId === project || f.projectId === null,
        )

        return json(route, { filters: visible })
      }
      if (path === '/filters' && method === 'POST') {
        if (state.limitNext) {
          state.limitNext = false

          return json(route, { statusCode: 409, message: 'Conflict', reason: 'filter_limit' }, 409)
        }
        if (body!['shared'] === true && (state.forbidShare || !state.canManage)) {
          state.forbidShare = false

          return json(route, { statusCode: 403, message: 'Forbidden' }, 403)
        }
        counter += 1
        const created = savedFilter(
          String(counter),
          body!['name'],
          body!['projectId'],
          body!['query'],
          {
            shared: body!['shared'] === true,
          },
        )
        state.filters.push(created)

        return json(route, created, 201)
      }
      const target = state.filters.find((f) => path === `/filters/${f.id}`)
      if (target === undefined) {
        return json(route, { statusCode: 404, message: 'Not Found' }, 404)
      }
      if (!target.mine && !(target.shared && state.canManage)) {
        return json(route, { statusCode: 403, message: 'Forbidden' }, 403)
      }
      if (method === 'PATCH') {
        Object.assign(target, body, { updatedAt: '2026-11-17T10:00:00.000Z' })

        return json(route, target)
      }
      state.filters = state.filters.filter((f) => f !== target)

      return route.fulfill({ status: 204 })
    },
  )

  return state
}
