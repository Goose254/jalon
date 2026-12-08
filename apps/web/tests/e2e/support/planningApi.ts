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
  WORKFLOW,
  type MockIssue,
  type MockPerson,
} from '@tests/e2e/support/ticketsData'

type SprintState = 'planned' | 'active' | 'closed'

export type MockSprint = {
  id: string
  name: string
  goal: string
  state: SprintState
  position: number
  startDate: string | null
  endDate: string | null
  startedAt: string | null
  completedAt: string | null
  /** Tickets présents au démarrage, pour le rapport */
  committed: string[]
  /** Ce que la clôture a laissé : fait, reporté, retiré */
  report: { done: string[]; carried: string[] } | null
}

/** Ce que le faux serveur de planification retient et les réglages de scénario. */
export type PlanningApiState = {
  issues: MockIssue[]
  /** Ordre des tickets par rang, du premier au dernier */
  order: string[]
  sprints: MockSprint[]
  sprintsEnabled: boolean
  /** Statuts atteignables par ticket (par numéro) ; absent : tous les autres statuts */
  targets: Record<number, string[]>
  /** La prochaine requête de déplacement échoue avec ce statut et ce motif */
  moveFailure: { status: number; reason?: string } | null
  /** Nombre de tickets servis par page du backlog */
  pageSize: number
  /** Tickets de plus que le tableau ne sert pas, par statut */
  beyond: Record<string, number>
  /** Nombre de lectures du tableau, pour constater un rechargement */
  boardReads: number
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** Limites d'en-cours par identifiant de statut ; absent : pas de limite */
  wipLimits: Record<string, number>
  /** Vrai quand une colonne pleine refuse l'entrée d'une carte */
  wipBlocking: boolean
  /** Tickets terminés repliés hors de la colonne, par identifiant de statut ; absent : aucun */
  older: Record<string, number>
}

export const EPIC = {
  id: '80000000-0000-4000-8000-000000000009',
  key: 'ALP-9',
  number: 9,
  title: 'Refonte du portail',
  epicColor: null as string | null,
}

export const SPRINT_IDS = {
  one: '90000000-0000-4000-8000-000000000001',
  two: '90000000-0000-4000-8000-000000000002',
  closed: '90000000-0000-4000-8000-000000000003',
}

const base = `/projects/${PROJECT_IDS.alpha}`

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const refuse = (route: Route, status: number, reason?: string, extra: object = {}): Promise<void> =>
  json(
    route,
    { statusCode: status, message: 'Refus', ...(reason === undefined ? {} : { reason }), ...extra },
    status,
  )

const ref = (sprint: MockSprint) => ({ id: sprint.id, name: sprint.name, state: sprint.state })

/** Responsable dont l'avatar est une image intégrée : les cartes et les lignes doivent la montrer. */
export const PRESET_ASSIGNEE: MockPerson = {
  ...PEOPLE.sam,
  avatar: { kind: 'preset', preset: 'orbit' },
}

/** Tickets de départ : trois à faire, deux en cours, un terminé. */
export const seedPlanningIssues = (): MockIssue[] => {
  const make = (number: number, title: string, over: Partial<MockIssue> = {}): MockIssue =>
    issue(PROJECT_IDS.alpha, `ALP-${number}`, number, title, over)

  return [
    make(1, 'Maquette du portail', {
      points: 3,
      assignee: PEOPLE.ada,
      parent: EPIC,
      labels: ['ux', 'urgent'],
    }),
    make(2, 'Page de connexion', {
      points: 5,
      assignee: PRESET_ASSIGNEE,
      parent: EPIC,
      labels: ['ux'],
    }),
    make(3, 'Documentation', { points: 2, assignee: PEOPLE.ada }),
    make(4, "Erreur à l'export", {
      type: typeRef(TYPE_IDS.bug),
      priority: 'high',
      status: statusRef(STATUS_IDS.doing),
      labels: ['urgent'],
    }),
    make(5, 'Recette des écrans', {
      status: statusRef(STATUS_IDS.doing),
      points: 1,
      assignee: PRESET_ASSIGNEE,
    }),
    make(6, 'Mise en production', { status: statusRef(STATUS_IDS.done), points: 8 }),
  ]
}

/** Deux sprints (un actif, un planifié) et un sprint clos pour les scénarios avec sprints. */
export const seedSprints = (): MockSprint[] => [
  {
    id: SPRINT_IDS.one,
    name: 'Sprint 1',
    goal: 'Livrer la connexion',
    state: 'active',
    position: 1,
    startDate: '2026-11-09',
    endDate: '2026-11-20',
    startedAt: '2026-11-09T08:00:00.000Z',
    completedAt: null,
    committed: [],
    report: null,
  },
  {
    id: SPRINT_IDS.two,
    name: 'Sprint 2',
    goal: '',
    state: 'planned',
    position: 2,
    startDate: null,
    endDate: null,
    startedAt: null,
    completedAt: null,
    committed: [],
    report: null,
  },
  {
    id: SPRINT_IDS.closed,
    name: 'Sprint 0',
    goal: '',
    state: 'closed',
    position: 0,
    startDate: '2026-10-26',
    endDate: '2026-11-06',
    startedAt: '2026-10-26T08:00:00.000Z',
    completedAt: '2026-11-06T17:00:00.000Z',
    committed: ['ALP-6', 'ALP-5'],
    report: { done: ['ALP-6'], carried: ['ALP-5'] },
  },
]

/** Les trois façons de donner une place, appliquées à l'ordre. */
const place = (order: string[], id: string, body: any): string[] => {
  const rest = order.filter((other) => other !== id)
  if (body.before !== undefined) rest.splice(rest.indexOf(body.before), 0, id)
  else if (body.after !== undefined) rest.splice(rest.indexOf(body.after) + 1, 0, id)
  else if (body.at === 'top') rest.unshift(id)
  else rest.push(id)

  return rest
}

/**
 * Installe un faux serveur de planification par-dessus ceux des projets et des tickets : tableau, backlog,
 * sprints et classement, avec les refus que l'API sait donner. Les routes qui n'en font pas partie sont rendues.
 */
export const installPlanningApi = async (
  page: Page,
  over: Partial<PlanningApiState> = {},
): Promise<PlanningApiState> => {
  const issues = over.issues ?? seedPlanningIssues()
  const state: PlanningApiState = {
    issues,
    order: issues.map((entry) => entry.id),
    sprints: [],
    sprintsEnabled: false,
    targets: {},
    moveFailure: null,
    pageSize: 100,
    beyond: {},
    boardReads: 0,
    sent: {},
    wipLimits: {},
    wipBlocking: false,
    older: {},
    ...over,
  }
  const byId = (id: string) => state.issues.find((entry) => entry.id === id)
  const sorted = (list: MockIssue[]) =>
    [...list].sort((a, b) => state.order.indexOf(a.id) - state.order.indexOf(b.id))
  const reRank = (): void =>
    state.order.forEach((id, index) => {
      byId(id)!.rank = `0|${String(index + 1).padStart(6, '0')}`
    })
  const sprintOf = (id: string) => state.sprints.find((entry) => entry.id === id)
  const view = (sprint: MockSprint) => {
    const own = state.issues.filter((entry) => entry.sprint?.id === sprint.id)
    const done = (entry: MockIssue) => entry.status.category === 'done'
    const points = (list: MockIssue[]) => list.reduce((sum, entry) => sum + (entry.points ?? 0), 0)

    return {
      id: sprint.id,
      name: sprint.name,
      goal: sprint.goal,
      state: sprint.state,
      position: sprint.position,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      startedAt: sprint.startedAt,
      completedAt: sprint.completedAt,
      totals: {
        issues: own.length,
        points: points(own),
        doneIssues: own.filter(done).length,
        donePoints: points(own.filter(done)),
      },
    }
  }
  const attach = (entry: MockIssue, sprint: MockSprint | null): void => {
    entry.sprint = sprint === null ? null : ref(sprint)
    entry.version += 1
  }
  reRank()

  await page.route(
    (url: URL) =>
      url.pathname.startsWith(`/api${base}/`) &&
      /\/(board|backlog|sprints|issues\/rank|issues\/\d+\/transitions)/.test(url.pathname),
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
      const rel = path.slice(base.length)

      const transitions = /^\/issues\/(\d+)\/transitions$/.exec(rel)
      if (transitions !== null && method === 'GET') {
        const target = state.issues.find((entry) => entry.number === Number(transitions[1]))
        if (target === undefined) return refuse(route, 404)
        const allowed = state.targets[target.number] ?? WORKFLOW.statuses.map((status) => status.id)

        return json(route, {
          transitions: allowed
            .filter((id) => id !== target.status.id)
            .map((id) => ({ id: `t-${id}`, name: 'Passer', toStatus: statusRef(id) })),
        })
      }
      if (transitions !== null) return route.fallback()

      if (rel === '/board' && method === 'GET') {
        state.boardReads += 1
        const params = url.searchParams
        const active = state.sprints.find((entry) => entry.state === 'active') ?? null
        let list = sorted(state.issues).filter((entry) => !entry.type.isEpic)
        if (state.sprintsEnabled) list = list.filter((entry) => entry.sprint?.id === active?.id)
        const assignee = params.get('assignee')
        if (assignee === 'me') list = list.filter((entry) => entry.assignee?.id === PEOPLE.ada.id)
        else if (assignee === 'none') list = list.filter((entry) => entry.assignee === null)
        else if (assignee !== null) list = list.filter((entry) => entry.assignee?.id === assignee)
        const epic = params.get('epic')
        if (epic === 'none') list = list.filter((entry) => entry.parent === null)
        else if (epic !== null) list = list.filter((entry) => entry.parent?.id === epic)
        if (params.get('type') !== null)
          list = list.filter((entry) => entry.type.id === params.get('type'))
        for (const name of params.getAll('label')) {
          list = list.filter((entry) => entry.labels.includes(name))
        }
        const text = (params.get('q') ?? '').toLowerCase()
        if (text !== '') list = list.filter((entry) => entry.title.toLowerCase().includes(text))

        return json(route, {
          sprintsEnabled: state.sprintsEnabled,
          wipLimitsBlocking: state.wipBlocking,
          doneWindowDays: 14,
          doneBefore: '2026-11-19',
          sprint: active === null || !state.sprintsEnabled ? null : view(active),
          columns: WORKFLOW.statuses.map((status) => {
            const own = list.filter((entry) => entry.status.id === status.id)
            const shown = own.slice(0, 200)

            return {
              status: {
                id: status.id,
                name: status.name,
                category: status.category,
                position: status.position,
                wipLimit: state.wipLimits[status.id] ?? null,
              },
              issues: shown,
              total: own.length,
              points: own.reduce((sum, entry) => sum + (entry.points ?? 0), 0),
              beyond: own.length - shown.length + (state.beyond[status.id] ?? 0),
              wipCount: own.length,
              older: state.older[status.id] ?? 0,
            }
          }),
        })
      }

      if (rel === '/board/move') {
        const target = byId(body!['issueId'])
        if (target === undefined) return refuse(route, 404)
        if (state.moveFailure !== null) {
          const failure = state.moveFailure
          state.moveFailure = null
          if (failure.reason === 'stale') {
            target.title = 'Titre changé ailleurs'
            target.version += 1

            return refuse(route, 409, 'stale', { current: target })
          }

          return refuse(route, failure.status, failure.reason)
        }
        if (body!['version'] !== target.version)
          return refuse(route, 409, 'stale', { current: target })
        if (body!['statusId'] !== target.status.id) {
          const allowed =
            state.targets[target.number] ?? WORKFLOW.statuses.map((status) => status.id)
          if (!allowed.includes(body!['statusId']))
            return refuse(route, 409, 'transition_not_allowed')
          const limit = state.wipLimits[body!['statusId']]
          const inColumn = state.issues.filter(
            (entry) => entry.status.id === body!['statusId'] && !entry.type.isEpic,
          ).length
          if (state.wipBlocking && limit !== undefined && inColumn >= limit)
            return refuse(route, 409, 'wip_limit_reached')
          target.status = statusRef(body!['statusId'])
        }
        state.order = place(state.order, target.id, body)
        reRank()
        target.version += 1

        return json(route, target)
      }

      if (rel === '/issues/rank') {
        const target = byId(body!['issueId'])
        if (target === undefined) return refuse(route, 404)
        if (state.moveFailure !== null) {
          const failure = state.moveFailure
          state.moveFailure = null

          return refuse(route, failure.status, failure.reason)
        }
        if (body!['version'] !== target.version)
          return refuse(route, 409, 'stale', { current: target })
        state.order = place(state.order, target.id, body)
        reRank()
        target.version += 1

        return json(route, target)
      }

      if (rel === '/backlog') {
        const group = url.searchParams.get('group')
        const cursor = Number(url.searchParams.get('cursor') ?? 0)
        const open = sorted(state.issues).filter(
          (entry) => entry.status.category !== 'done' && !entry.type.isEpic,
        )
        const groups: { id: string | null; sprint: MockSprint | null }[] = state.sprintsEnabled
          ? [
              ...state.sprints
                .filter((entry) => entry.state === 'active')
                .map((entry) => ({
                  id: entry.id as string | null,
                  sprint: entry as MockSprint | null,
                })),
              ...state.sprints
                .filter((entry) => entry.state === 'planned')
                .sort((a, b) => a.position - b.position)
                .map((entry) => ({
                  id: entry.id as string | null,
                  sprint: entry as MockSprint | null,
                })),
              { id: null, sprint: null },
            ]
          : [{ id: null, sprint: null }]

        return json(route, {
          sprintsEnabled: state.sprintsEnabled,
          groups: groups
            .filter((entry) => group === null || (entry.id ?? 'backlog') === group)
            .map((entry) => {
              const own = open.filter((candidate) =>
                state.sprintsEnabled && entry.id !== null
                  ? candidate.sprint?.id === entry.id
                  : (candidate.sprint === null || candidate.sprint.state === 'closed') &&
                    entry.id === null,
              )
              const page = own.slice(cursor, cursor + state.pageSize)
              const next = cursor + state.pageSize

              return {
                id: entry.id,
                kind: entry.id === null ? 'backlog' : 'sprint',
                sprint: entry.sprint === null ? null : view(entry.sprint),
                issues: page,
                total: own.length,
                points: own.reduce((sum, candidate) => sum + (candidate.points ?? 0), 0),
                nextCursor: next < own.length ? String(next) : null,
              }
            }),
        })
      }

      if (rel === '/sprints' && method === 'GET') {
        return json(route, {
          enabled: state.sprintsEnabled,
          sprints: state.sprints.map(view),
        })
      }
      if (rel === '/sprints' && method === 'POST') {
        const created: MockSprint = {
          id: `90000000-0000-4000-8000-0000000000${String(state.sprints.length + 10)}`,
          name: body!['name'],
          goal: body!['goal'] ?? '',
          state: 'planned',
          position: state.sprints.length + 1,
          startDate: body!['startDate'] ?? null,
          endDate: body!['endDate'] ?? null,
          startedAt: null,
          completedAt: null,
          committed: [],
          report: null,
        }
        if (state.sprints.some((entry) => entry.name === created.name))
          return refuse(route, 409, 'name_taken')
        state.sprints.push(created)

        return json(route, view(created), 201)
      }
      if (rel === '/sprints/enabled') {
        if (body!['enabled'] === false && state.sprints.some((entry) => entry.state === 'active')) {
          return refuse(route, 409, 'sprints_in_use')
        }
        state.sprintsEnabled = body!['enabled']

        return json(route, { enabled: state.sprintsEnabled })
      }
      if (rel === '/sprints/order') {
        ;(body!['ids'] as string[]).forEach((id, index) => {
          sprintOf(id)!.position = index + 1
        })

        return json(route, { sprints: state.sprints.map(view) })
      }

      const sprintRoute =
        /^\/sprints\/([^/]+)(?:\/(issues\/remove|issues|start|complete|report))?$/.exec(rel)
      const sprint = sprintRoute === null ? undefined : sprintOf(sprintRoute[1]!)
      if (sprintRoute === null || sprint === undefined) return refuse(route, 404)
      const action = sprintRoute[2]

      if (action === undefined && method === 'PATCH') {
        Object.assign(sprint, body)

        return json(route, view(sprint))
      }
      if (action === undefined && method === 'DELETE') {
        state.issues
          .filter((entry) => entry.sprint?.id === sprint.id)
          .forEach((entry) => attach(entry, null))
        state.sprints = state.sprints.filter((entry) => entry !== sprint)

        return route.fulfill({ status: 204 })
      }
      if (action === 'issues') {
        if (sprint.state === 'closed') return refuse(route, 409, 'sprint_closed')
        ;(body!['issueIds'] as string[]).forEach((id) => attach(byId(id)!, sprint))

        return json(route, view(sprint))
      }
      if (action === 'issues/remove') {
        ;(body!['issueIds'] as string[]).forEach((id) => attach(byId(id)!, null))

        return json(route, view(sprint))
      }
      if (action === 'start') {
        if (state.sprints.some((entry) => entry.state === 'active'))
          return refuse(route, 409, 'sprint_already_active')
        sprint.state = 'active'
        sprint.startDate = body!['startDate']
        sprint.endDate = body!['endDate']
        sprint.startedAt = '2026-11-17T08:00:00.000Z'
        sprint.committed = state.issues
          .filter((entry) => entry.sprint?.id === sprint.id)
          .map((entry) => entry.key)
        state.issues
          .filter((entry) => entry.sprint?.id === sprint.id)
          .forEach((entry) => {
            entry.sprint = ref(sprint)
          })

        return json(route, view(sprint))
      }
      if (action === 'complete') {
        const own = state.issues.filter((entry) => entry.sprint?.id === sprint.id)
        sprint.report = {
          done: own.filter((entry) => entry.status.category === 'done').map((entry) => entry.key),
          carried: own
            .filter((entry) => entry.status.category !== 'done')
            .map((entry) => entry.key),
        }
        const destination =
          body!['moveTo'] === 'backlog' ? null : (sprintOf(body!['moveTo']) ?? null)
        own
          .filter((entry) => entry.status.category !== 'done')
          .forEach((entry) => attach(entry, destination))
        sprint.state = 'closed'
        sprint.completedAt = '2026-11-17T17:00:00.000Z'

        return json(route, view(sprint))
      }
      if (action === 'report') {
        if (sprint.state !== 'closed') return refuse(route, 409, 'sprint_not_closed')
        const rows = sprint.committed.map((key) => state.issues.find((entry) => entry.key === key)!)
        const points = (list: MockIssue[]) =>
          list.reduce((sum, entry) => sum + (entry.points ?? 0), 0)
        const done = rows.filter((entry) => sprint.report!.done.includes(entry.key))
        const carried = rows.filter((entry) => sprint.report!.carried.includes(entry.key))
        const tally = (list: MockIssue[]) => ({ issues: list.length, points: points(list) })

        return json(route, {
          sprint: view(sprint),
          committed: tally(rows),
          completed: tally(done),
          carriedOver: tally(carried),
          added: { issues: 0, points: 0 },
          removed: { issues: 0, points: 0 },
          issues: rows.map((entry) => ({
            issueId: entry.id,
            key: entry.key,
            title: entry.title,
            points: entry.points,
            committed: true,
            present: true,
            done: sprint.report!.done.includes(entry.key),
          })),
          beyond: 0,
        })
      }

      return refuse(route, 404)
    },
  )

  return state
}
