import type { Page, Request, Route } from '@playwright/test'

import {
  ALL_PROJECT_KEYS,
  ME_ID,
  PROJECT_IDS,
  project,
  ROLES,
} from '@tests/e2e/support/projectsData'

export { PROJECT_IDS }

/** Clés de gestion du workflow et des champs, en plus de celles d'un administrateur de projet. */
export const MANAGER_KEYS: string[] = [
  ...ALL_PROJECT_KEYS,
  'project.workflow.manage',
  'project.fields.manage',
]

type MockStatus = {
  id: string
  name: string
  category: 'todo' | 'in_progress' | 'done'
  position: number
  issueCount: number
}
type MockTransition = {
  id: string
  name: string
  fromStatusId: string | null
  toStatusId: string
  roleIds: string[]
}
type MockType = {
  id: string
  name: string
  icon: string
  color: string
  isEpic: boolean
  position: number
  issueCount: number
}
type MockOption = { id: string; label: string; position: number; archived: boolean }
type MockField = {
  id: string
  key: string
  name: string
  kind: string
  required: boolean
  position: number
  typeIds: string[]
  archived: boolean
  options: MockOption[]
}

/** Ce que le faux serveur retient : définitions modifiables, corps reçus et réglages de scénario. */
export type SettingsApiState = {
  permissions: string[]
  statuses: MockStatus[]
  transitions: MockTransition[]
  types: MockType[]
  fields: MockField[]
  /** Champs et options dont des tickets portent une valeur : leur suppression est refusée */
  usedFieldIds: string[]
  usedOptionIds: string[]
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** La lecture des rôles du projet est refusée (droit de gérer les membres absent) */
  rolesForbidden: boolean
}

export const IDS = {
  todo: '50000000-0000-4000-8000-000000000001',
  doing: '50000000-0000-4000-8000-000000000002',
  done: '50000000-0000-4000-8000-000000000003',
  review: '50000000-0000-4000-8000-000000000004',
  typeTask: '60000000-0000-4000-8000-000000000001',
  typeEpic: '60000000-0000-4000-8000-000000000002',
  typeBug: '60000000-0000-4000-8000-000000000003',
  fieldPriority: '70000000-0000-4000-8000-000000000001',
  fieldNote: '70000000-0000-4000-8000-000000000002',
  fieldOld: '70000000-0000-4000-8000-000000000003',
  optionLow: '71000000-0000-4000-8000-000000000001',
  optionHigh: '71000000-0000-4000-8000-000000000002',
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const conflict = (route: Route, reason: string): Promise<void> =>
  json(route, { statusCode: 409, message: 'Conflict', reason }, 409)

const reindex = <Item extends { position: number }>(items: Item[]): void =>
  items.forEach((item: Item, index: number): void => {
    item.position = index
  })

/** Place `id` à l'indice `at` d'une liste rangée par position, comme le serveur. */
const place = <Item extends { id: string; position: number }>(
  items: Item[],
  id: string,
  at: number,
): void => {
  items.sort((a: Item, b: Item): number => a.position - b.position)
  const index: number = items.findIndex((item: Item): boolean => item.id === id)
  const [moved] = items.splice(index, 1)
  items.splice(Math.min(at, items.length), 0, moved as Item)
  reindex(items)
}

const defaults = (): SettingsApiState => ({
  permissions: MANAGER_KEYS,
  statuses: [
    { id: IDS.todo, name: 'À faire', category: 'todo', position: 0, issueCount: 3 },
    { id: IDS.doing, name: 'En cours', category: 'in_progress', position: 1, issueCount: 2 },
    { id: IDS.review, name: 'Relecture', category: 'in_progress', position: 2, issueCount: 0 },
    { id: IDS.done, name: 'Terminé', category: 'done', position: 3, issueCount: 5 },
  ],
  transitions: [
    { id: 't1', name: 'Démarrer', fromStatusId: IDS.todo, toStatusId: IDS.doing, roleIds: [] },
    { id: 't2', name: 'Terminer', fromStatusId: null, toStatusId: IDS.done, roleIds: [] },
    { id: 't3', name: 'Rouvrir', fromStatusId: IDS.done, toStatusId: IDS.todo, roleIds: [] },
  ],
  types: [
    {
      id: IDS.typeEpic,
      name: 'Epic',
      icon: 'epic',
      color: 'violet',
      isEpic: true,
      position: 0,
      issueCount: 1,
    },
    {
      id: IDS.typeTask,
      name: 'Tâche',
      icon: 'task',
      color: 'blue',
      isEpic: false,
      position: 1,
      issueCount: 9,
    },
    {
      id: IDS.typeBug,
      name: 'Bug',
      icon: 'bug',
      color: 'red',
      isEpic: false,
      position: 2,
      issueCount: 0,
    },
  ],
  fields: [
    {
      id: IDS.fieldPriority,
      key: 'urgence',
      name: 'Urgence',
      kind: 'select',
      required: true,
      position: 0,
      typeIds: [],
      archived: false,
      options: [
        { id: IDS.optionLow, label: 'Faible', position: 0, archived: false },
        { id: IDS.optionHigh, label: 'Forte', position: 1, archived: false },
      ],
    },
    {
      id: IDS.fieldNote,
      key: 'reference',
      name: 'Référence client',
      kind: 'text',
      required: false,
      position: 1,
      typeIds: [IDS.typeBug],
      archived: false,
      options: [],
    },
    {
      id: IDS.fieldOld,
      key: 'ancien',
      name: 'Ancien champ',
      kind: 'number',
      required: false,
      position: 2,
      typeIds: [],
      archived: true,
      options: [],
    },
  ],
  usedFieldIds: [IDS.fieldPriority],
  usedOptionIds: [IDS.optionHigh],
  sent: {},
  rolesForbidden: false,
})

/** Installe un faux serveur de workflow et de champs : toutes les routes `/api` sont interceptées. */
export const installSettingsApi = async (
  page: Page,
  over: Partial<SettingsApiState> = {},
): Promise<SettingsApiState> => {
  const state: SettingsApiState = { ...defaults(), ...over }
  let counter = 100

  await page.route(
    (url: URL) => url.pathname.startsWith('/api/'),
    async (route: Route) => {
      const request: Request = route.request()
      const path: string = new URL(request.url()).pathname.replace('/api', '')
      const method: string = request.method()
      const raw: string | null = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, unknown>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }
      const id = (): string => `90000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`

      if (path === '/auth/me') {
        return json(route, {
          id: ME_ID,
          email: 'ada.admin@example.com',
          displayName: 'Ada Admin',
          isInstanceAdmin: false,
          signInMethod: 'local',
          instancePermissions: [],
        })
      }
      const base = `/projects/${PROJECT_IDS.alpha}`
      if (path === base) {
        return json(
          route,
          project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
            permissions: state.permissions,
          }),
        )
      }
      if (path === `${base}/roles`) {
        if (state.rolesForbidden) {
          return json(route, { statusCode: 403, message: 'Forbidden' }, 403)
        }

        return json(route, { roles: ROLES.map((role) => ({ ...role, keys: [], grantable: true })) })
      }
      if (path === `${base}/workflow` && method === 'GET') {
        return json(route, {
          types: state.types,
          statuses: state.statuses,
          transitions: state.transitions,
        })
      }
      if (path === `${base}/fields` && method === 'GET') {
        return json(route, { fields: state.fields })
      }

      const status = /^\/projects\/[^/]+\/workflow\/statuses(?:\/([^/]+))?$/.exec(path)
      if (status) {
        const [, statusId] = status
        const current = state.statuses.find((s) => s.id === statusId)
        if (method === 'POST') {
          if (state.statuses.some((s) => s.name === body?.['name'])) {
            return conflict(route, 'name_taken')
          }
          const created = {
            id: id(),
            name: String(body?.['name']),
            category: body?.['category'] as MockStatus['category'],
            position: state.statuses.length,
            issueCount: 0,
          }
          state.statuses.push(created)

          return json(route, created, 201)
        }
        if (!current) {
          return json(route, { statusCode: 404, message: 'Not Found' }, 404)
        }
        const lastDone =
          current.category === 'done' &&
          state.statuses.filter((s) => s.category === 'done').length === 1
        if (method === 'PATCH') {
          if (lastDone && body?.['category'] !== undefined && body['category'] !== 'done') {
            return conflict(route, 'last_done_status')
          }
          if (typeof body?.['name'] === 'string') {
            current.name = body['name']
          }
          if (typeof body?.['category'] === 'string') {
            current.category = body['category'] as MockStatus['category']
          }
          if (typeof body?.['position'] === 'number') {
            place(state.statuses, current.id, body['position'])
          }

          return json(route, current)
        }
        const moveTo: string | null = new URL(request.url()).searchParams.get('moveTo')
        if (state.statuses.length === 1) {
          return conflict(route, 'last_status')
        }
        if (lastDone) {
          return conflict(route, 'last_done_status')
        }
        const target = state.statuses.find((s) => s.id === moveTo)
        if (current.issueCount > 0 && !target) {
          return conflict(route, 'status_in_use')
        }
        if (target) {
          target.issueCount += current.issueCount
        }
        state.statuses = state.statuses.filter((s) => s.id !== current.id)
        reindex(state.statuses)
        state.transitions = state.transitions.filter(
          (t) => t.fromStatusId !== current.id && t.toStatusId !== current.id,
        )

        return route.fulfill({ status: 204 })
      }

      const transition = /^\/projects\/[^/]+\/workflow\/transitions(?:\/([^/]+))?$/.exec(path)
      if (transition) {
        const current = state.transitions.find((t) => t.id === transition[1])
        if (method === 'POST') {
          const created = { id: id(), roleIds: [], ...body } as unknown as MockTransition
          state.transitions.push(created)

          return json(route, created, 201)
        }
        if (!current) {
          return json(route, { statusCode: 404, message: 'Not Found' }, 404)
        }
        if (method === 'PATCH') {
          Object.assign(current, body)

          return json(route, current)
        }
        state.transitions = state.transitions.filter((t) => t.id !== current.id)

        return route.fulfill({ status: 204 })
      }

      const type = /^\/projects\/[^/]+\/workflow\/types(?:\/([^/]+))?$/.exec(path)
      if (type) {
        const current = state.types.find((t) => t.id === type[1])
        if (method === 'POST') {
          const created = {
            id: id(),
            icon: 'task',
            color: 'blue',
            isEpic: false,
            position: state.types.length,
            issueCount: 0,
            ...body,
          } as unknown as MockType
          state.types.push(created)

          return json(route, created, 201)
        }
        if (!current) {
          return json(route, { statusCode: 404, message: 'Not Found' }, 404)
        }
        if (method === 'PATCH') {
          Object.assign(current, body)

          return json(route, current)
        }
        if (current.issueCount > 0) {
          return conflict(route, 'type_in_use')
        }
        state.types = state.types.filter((t) => t.id !== current.id)

        return route.fulfill({ status: 204 })
      }

      const field =
        /^\/projects\/[^/]+\/fields(?:\/(order)|\/([^/]+)(?:\/(archive|restore)|\/options(?:\/(order)|\/([^/]+)(?:\/(archive|restore))?)?)?)?$/.exec(
          path,
        )
      if (field) {
        const [, fieldsOrder, fieldId, fieldAction, optionsOrder, optionId, optionAction] = field
        if (fieldsOrder) {
          const ids = (body as { ids: string[] }).ids
          state.fields.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
          reindex(state.fields)

          return json(route, { fields: state.fields })
        }
        if (method === 'POST' && fieldId === undefined) {
          const created: MockField = {
            id: id(),
            key: String(body?.['name']).toLowerCase(),
            name: String(body?.['name']),
            kind: String(body?.['kind']),
            required: body?.['required'] === true,
            position: state.fields.length,
            typeIds: (body?.['typeIds'] as string[] | undefined) ?? [],
            archived: false,
            options: [],
          }
          if (state.fields.some((f) => f.name === created.name)) {
            return conflict(route, 'name_taken')
          }
          state.fields.push(created)

          return json(route, created, 201)
        }
        const current = state.fields.find((f) => f.id === fieldId)
        if (!current) {
          return json(route, { statusCode: 404, message: 'Not Found' }, 404)
        }
        if (fieldAction) {
          current.archived = fieldAction === 'archive'

          return json(route, current)
        }
        if (optionsOrder) {
          const ids = (body as { ids: string[] }).ids
          current.options.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
          reindex(current.options)

          return json(route, current)
        }
        if (method === 'POST' && optionId === undefined && path.endsWith('/options')) {
          const label = String(body?.['label'])
          if (current.options.some((o) => o.label === label)) {
            return conflict(route, 'name_taken')
          }
          current.options.push({
            id: id(),
            label,
            position: current.options.length,
            archived: false,
          })

          return json(route, current, 201)
        }
        if (optionId) {
          const option = current.options.find((o) => o.id === optionId)
          if (!option) {
            return json(route, { statusCode: 404, message: 'Not Found' }, 404)
          }
          if (optionAction) {
            option.archived = optionAction === 'archive'

            return json(route, current)
          }
          if (method === 'PATCH') {
            Object.assign(option, body)

            return json(route, current)
          }
          if (state.usedOptionIds.includes(option.id)) {
            return conflict(route, 'option_in_use')
          }
          current.options = current.options.filter((o) => o.id !== option.id)

          return route.fulfill({ status: 204 })
        }
        if (method === 'PATCH') {
          Object.assign(current, body)

          return json(route, current)
        }
        if (state.usedFieldIds.includes(current.id)) {
          return conflict(route, 'field_in_use')
        }
        state.fields = state.fields.filter((f) => f.id !== current.id)

        return route.fulfill({ status: 204 })
      }

      return json(route, { statusCode: 404, message: 'Not Found' }, 404)
    },
  )

  return state
}
