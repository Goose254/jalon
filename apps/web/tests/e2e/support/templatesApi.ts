/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { TYPE_IDS } from '@tests/e2e/support/ticketsData'

/** Modèle de ticket tel que l'API le sert */
export type MockTemplate = {
  id: string
  name: string
  summary: string
  typeId: string
  titlePrefix: string
  description: object | null
  priority: string | null
  labels: string[]
  isDefault: boolean
  position: number
}

/** Ce que le faux serveur des modèles retient */
export type TemplatesApiState = {
  templates: MockTemplate[]
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** La liste répond 500 : la création d'un ticket doit rester possible */
  failList: boolean
}

const paragraph = (text: string): object => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

/** Trois modèles : un défaut pour Story, un défaut et un autre pour Bug. */
export const seedTemplates = (): MockTemplate[] => [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    name: 'Récit utilisateur',
    summary: 'Le besoin vu par la personne qui utilise le produit',
    typeId: TYPE_IDS.story,
    titlePrefix: 'En tant que ',
    description: paragraph("Critères d'acceptation"),
    priority: null,
    labels: [],
    isDefault: true,
    position: 0,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    name: 'Anomalie',
    summary: 'Pour signaler un défaut reproductible',
    typeId: TYPE_IDS.bug,
    titlePrefix: '[Bug] ',
    description: paragraph('Étapes pour reproduire'),
    priority: 'high',
    labels: ['qa'],
    isDefault: true,
    position: 1,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    name: 'Incident',
    summary: '',
    typeId: TYPE_IDS.bug,
    titlePrefix: '[Incident] ',
    description: null,
    priority: null,
    labels: ['prod'],
    isDefault: false,
    position: 2,
  },
]

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Installe le faux serveur des modèles du projet Alpha ; sans état fourni, le projet n'a aucun modèle. */
export const installTemplatesApi = async (
  page: Page,
  over: Partial<TemplatesApiState> = {},
): Promise<TemplatesApiState> => {
  const state: TemplatesApiState = { templates: [], sent: {}, failList: false, ...over }
  let counter = 100

  await page.route(
    (url: URL) => /^\/api\/projects\/[^/]+\/issue-templates(\/|$)/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }
      const match = /^\/projects\/([^/]+)\/issue-templates(?:\/([^/]+))?(?:\/(default))?$/.exec(
        path,
      )
      if (!match || match[1] !== PROJECT_IDS.alpha) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      const [, , id, sub] = match
      const found = state.templates.find((template) => template.id === id)

      if (id === undefined && method === 'GET') {
        return state.failList
          ? json(route, { statusCode: 500, message: 'Erreur' }, 500)
          : json(route, { templates: state.templates })
      }
      if (id === undefined && method === 'POST') {
        if (body!['isDefault'] === true) {
          state.templates.forEach((other) => {
            if (other.typeId === body!['typeId']) other.isDefault = false
          })
        }
        const created: MockTemplate = {
          id: `a0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
          position: state.templates.length,
          ...(body as Omit<MockTemplate, 'id' | 'position'>),
        }
        state.templates.push(created)

        return json(route, created, 201)
      }
      if (found === undefined) {
        return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
      }
      if (method === 'DELETE') {
        state.templates = state.templates.filter((template) => template !== found)

        return route.fulfill({ status: 204 })
      }
      const change = sub === 'default' ? { isDefault: body!['isDefault'] } : body!
      if (change['isDefault'] === true) {
        state.templates.forEach((other) => {
          if (other.typeId === (change['typeId'] ?? found.typeId)) other.isDefault = false
        })
      }
      Object.assign(found, change)

      return json(route, found)
    },
  )

  return state
}
