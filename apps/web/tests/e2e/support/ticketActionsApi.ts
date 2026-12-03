/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { listIssues } from '@tests/e2e/support/issueList'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import {
  installTicketsApi,
  WORKER_PERMISSIONS,
  type TicketsApiState,
} from '@tests/e2e/support/ticketsApi'
import {
  issue,
  PEOPLE,
  statusRef,
  STATUS_IDS,
  WORKFLOW,
  type MockIssue,
} from '@tests/e2e/support/ticketsData'

export const SUBTASK_TYPE_ID = '50000000-0000-4000-8000-000000000009'
const SUBTASK_TYPE = {
  id: SUBTASK_TYPE_ID,
  name: 'Sous-tâche',
  icon: 'subtask',
  color: 'grey',
  isEpic: false,
  isSubtask: true,
  position: 5,
  issueCount: 0,
}

/** Permissions d'un membre qui peut aussi déplacer des tickets et les mettre dans des sprints. */
export const ACTION_PERMISSIONS: string[] = [...WORKER_PERMISSIONS, 'issue.move', 'sprint.manage']

/** Ce que le faux serveur des actions retient : les corps reçus et les réglages de scénario. */
export type ActionsApiState = {
  tickets: TicketsApiState
  /** Corps JSON reçus, par `MÉTHODE /chemin` relatif au projet */
  sent: Record<string, any[]>
  /** Numéros de tickets que l'action en lot ignore, avec le motif */
  bulkSkips: Record<number, string>
  /** Vrai : le workflow permet de passer chaque sous-tâche au statut terminé du parent */
  cascade: boolean
  /** Vrai : l'export dépasse le plafond */
  exportTooLarge: boolean
  /** Adresses d'export demandées */
  exports: string[]
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Un ticket tel que l'API le sert : le type porte son drapeau, le parent ses sous-tâches comptées. */
const served = (all: MockIssue[], ticket: MockIssue): MockIssue => {
  const children = all.filter(
    (other) => other.parent?.number === ticket.number && other.type.id === SUBTASK_TYPE_ID,
  )

  return {
    ...ticket,
    type: { ...ticket.type, isSubtask: ticket.type.id === SUBTASK_TYPE_ID },
    subtaskCount: children.length,
    subtaskDone: children.filter((child) => child.status.category === 'done').length,
  } as MockIssue
}

/** Un sous-ticket de `parent`, tel que la création le rend. */
export const subtaskOf = (
  parent: MockIssue,
  number: number,
  title: string,
  over: Partial<MockIssue> = {},
): MockIssue =>
  issue(parent.projectId, `ALP-${number}`, number, title, {
    type: { ...SUBTASK_TYPE } as MockIssue['type'],
    parent: { id: parent.id, key: parent.key, number: parent.number, title: parent.title },
    ...over,
  })

/**
 * Faux serveurs de projets et de tickets, et par-dessus eux les routes des sous-tâches, de la copie, du déplacement,
 * des actions en lot et de l'export. Les routes qu'il ne traite pas sont rendues au faux serveur de tickets.
 */
export const installActionScreens = async (
  page: Page,
  permissions: string[] = ACTION_PERMISSIONS,
): Promise<ActionsApiState> => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { category: 'Interne', permissions }),
      project(PROJECT_IDS.beta, 'BET', 'Application mobile', {
        lead: null,
        permissions: ['project.read', 'issue.create'],
      }),
    ],
  })
  const tickets = await installTicketsApi(page)
  const state: ActionsApiState = {
    tickets,
    sent: {},
    bulkSkips: {},
    cascade: true,
    exportTooLarge: false,
    exports: [],
  }
  const base = `/api/projects/${PROJECT_IDS.alpha}`
  const find = (number: number): MockIssue | undefined =>
    tickets.issues.find((i) => i.number === number)
  let moved: MockIssue | null = null
  let movedFrom = 0

  await page.route(`**/api/projects/${PROJECT_IDS.beta}/issues/9`, (route) =>
    json(route, moved ?? { statusCode: 404 }, moved === null ? 404 : 200),
  )
  await page.route(
    (url: URL) => url.pathname.startsWith(base),
    async (route: Route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.slice(base.length)
      const method = request.method()
      const body: any = request.postData() === null ? null : JSON.parse(request.postData()!)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }

      if (method === 'GET' && path === '/workflow') {
        return json(route, { ...WORKFLOW, types: [...WORKFLOW.types, SUBTASK_TYPE] })
      }
      if (method === 'GET' && path === '/issues') {
        const params = url.searchParams
        const parent = params.get('parent')
        const parentNumber = parent === null || parent === 'none' ? null : Number(parent.slice(-12))
        const shown = tickets.issues.filter((i) => {
          const sub = i.type.id === SUBTASK_TYPE_ID
          const children = tickets.issues.filter(
            (c) => c.parent?.number === i.number && c.type.id === SUBTASK_TYPE_ID,
          )
          return (
            (!sub || params.get('subtasks') === 'true' || parentNumber !== null) &&
            (params.get('hasSubtasks') === null ||
              (params.get('hasSubtasks') === 'true') === children.length > 0) &&
            (parentNumber === null || i.parent?.number === parentNumber)
          )
        })
        const copy = new URLSearchParams(params)
        copy.delete('parent')
        const page_ = listIssues(shown, copy, false, 'number')

        return json(route, { ...page_, issues: page_.issues.map((i) => served(tickets.issues, i)) })
      }
      const single = /^\/issues\/(\d+)$/.exec(path)
      if (method === 'GET' && single !== null) {
        // Comme le serveur : l'ancien numéro d'un ticket déplacé le sert encore, depuis son projet actuel.
        if (moved !== null && Number(single[1]) === movedFrom) {
          return json(route, moved)
        }
        const found = find(Number(single[1]))

        return found === undefined ? route.fallback() : json(route, served(tickets.issues, found))
      }
      if (method === 'POST' && path === '/issues' && body.typeId === SUBTASK_TYPE_ID) {
        const parent = tickets.issues.find((i) => i.id === body.parentId)!
        const number = Math.max(...tickets.issues.map((i) => i.number)) + 1
        const created = subtaskOf(parent, number, body.title, {
          assignee: Object.values(PEOPLE).find((p) => p.id === body.assigneeId) ?? null,
        })
        tickets.issues.push(created)

        return json(route, served(tickets.issues, created), 201)
      }
      const transition = /^\/issues\/(\d+)\/transitions$/.exec(path)
      if (method === 'POST' && transition !== null) {
        const target = find(Number(transition[1]))!
        const open = tickets.issues.filter(
          (i) =>
            i.parent?.number === target.number &&
            i.type.id === SUBTASK_TYPE_ID &&
            i.status.category !== 'done',
        )
        const toDone = body.transitionId === STATUS_IDS.done
        if (toDone && open.length > 0) {
          if (body.confirmSubtasks !== true || !state.cascade) {
            return json(
              route,
              {
                statusCode: 409,
                message: 'Conflict',
                reason: 'subtasks_not_done',
                openSubtasks: open.length,
                cascade: state.cascade,
                target: { id: STATUS_IDS.done, name: 'Terminé' },
              },
              409,
            )
          }
          open.forEach((child) => {
            child.status = statusRef(STATUS_IDS.done)
            child.version += 1
          })
        }

        return route.fallback()
      }
      const clone = /^\/issues\/(\d+)\/clone$/.exec(path)
      if (method === 'POST' && clone !== null) {
        const source = find(Number(clone[1]))!
        const number = Math.max(...tickets.issues.map((i) => i.number)) + 1
        const copy = issue(source.projectId, `ALP-${number}`, number, body.title, {
          type: source.type,
          priority: source.priority,
          description: source.description,
          labels: body.copy?.labels === true ? source.labels : [],
        })
        tickets.issues.unshift(copy)
        const subtasks = tickets.issues.filter((i) => i.parent?.number === source.number)
        if (body.copy?.subtasks === true) {
          subtasks.forEach((child, index) =>
            tickets.issues.push(subtaskOf(copy, number + 1 + index, child.title)),
          )
        }

        return json(
          route,
          {
            issue: served(tickets.issues, copy),
            copied: {
              subtasks: body.copy?.subtasks === true ? subtasks.length : 0,
              links: 0,
              attachments: 0,
              watchers: 0,
            },
            skipped: { subtasks: 0, links: 0, attachments: 0 },
          },
          201,
        )
      }
      const move = /^\/issues\/(\d+)\/move(\/preview)?$/.exec(path)
      if (method === 'POST' && move !== null) {
        const source = find(Number(move[1]))
        if (source === undefined) {
          return json(route, { statusCode: 404, message: 'Introuvable.' }, 404)
        }
        const targetTypes = [
          { id: 'b1', name: 'Story' },
          { id: 'b2', name: 'Tâche' },
          { id: 'b3', name: 'Défaut' },
        ]
        const typeTo =
          targetTypes.find((t) => t.id === body.typeMap?.[source.type.id]) ??
          targetTypes.find((t) => t.name === source.type.name) ??
          null
        const dropped = Object.entries(source.custom).map(([key, value]) => ({
          ticket: source.key,
          key,
          name: 'Client',
          value: String(value),
        }))
        const plan = {
          target: { id: PROJECT_IDS.beta, key: 'BET', name: 'Application mobile' },
          types: [
            {
              from: { id: source.type.id, name: source.type.name, isEpic: false, isSubtask: false },
              to: typeTo,
              auto: typeTo?.name === source.type.name,
              candidates: targetTypes,
            },
          ],
          statuses: [
            {
              from: {
                id: source.status.id,
                name: source.status.name,
                category: source.status.category,
              },
              to: { id: 'c1', name: source.status.name },
              auto: true,
              candidates: [
                { id: 'c1', name: source.status.name, category: source.status.category },
              ],
            },
          ],
          tickets: [
            {
              id: source.id,
              key: source.key,
              title: source.title,
              kind: 'ticket',
              dropped,
              missingRequired: [],
            },
          ],
          cleared: {
            sprint: null,
            fixVersion: null,
            epic: source.parent?.key ?? null,
            detachedChildren: 0,
          },
          unmapped: typeTo === null,
        }
        if (move[2] !== undefined) {
          return json(route, plan)
        }
        if (plan.unmapped) {
          return json(
            route,
            { statusCode: 409, message: 'Conflict', reason: 'move_unmapped', plan },
            409,
          )
        }
        if (dropped.length > 0 && body.confirmDrops !== true) {
          return json(
            route,
            { statusCode: 409, message: 'Conflict', reason: 'move_drops_values', dropped },
            409,
          )
        }
        movedFrom = source.number
        moved = {
          ...source,
          id: source.id,
          key: 'BET-9',
          number: 9,
          projectId: PROJECT_IDS.beta,
          version: source.version + 1,
        }
        tickets.issues = tickets.issues.filter((i) => i !== source)

        return json(route, { issue: moved, subtasks: [], plan })
      }
      if (method === 'POST' && path === '/issues/bulk') {
        const ids: string[] = body.ids
        const results = ids.map((id) => {
          const found = tickets.issues.find((i) => i.id === id)
          if (found === undefined) {
            return { id, key: null, title: null, status: 'skipped', reason: 'not_found' }
          }
          const reason = state.bulkSkips[found.number]
          if (reason !== undefined) {
            return { id, key: found.key, title: found.title, status: 'skipped', reason }
          }
          if (body.dryRun !== true) {
            if (body.action.kind === 'status') found.status = statusRef(body.action.statusId)
            if (body.action.kind === 'assignee') {
              found.assignee =
                Object.values(PEOPLE).find((p) => p.id === body.action.assigneeId) ?? null
            }
            if (body.action.kind === 'archive') found.archivedAt = '2026-12-03T09:00:00.000Z'
            if (body.action.kind === 'restore') found.archivedAt = null
            if (body.action.kind === 'delete')
              tickets.issues = tickets.issues.filter((i) => i !== found)
            found.version += 1
          }

          return { id, key: found.key, title: found.title, status: 'done', reason: null }
        })
        const count = (s: string) => results.filter((r) => r.status === s).length

        return json(route, {
          results,
          summary: { done: count('done'), skipped: count('skipped'), failed: count('failed') },
        })
      }
      if (method === 'GET' && path === '/exports/issues') {
        state.exports.push(url.search)
        if (state.exportTooLarge) {
          return json(
            route,
            {
              statusCode: 409,
              message: 'Conflict',
              reason: 'export_too_large',
              total: 12000,
              max: 10000,
            },
            409,
          )
        }
        const csv = `\uFEFFkey,title\r\n${tickets.issues.map((i) => `${i.key},${i.title}`).join('\r\n')}\r\n`

        return route.fulfill({
          status: 200,
          contentType: 'text/csv; charset=utf-8',
          headers: { 'Content-Disposition': 'attachment; filename="ALP-tickets-2026-11-17.csv"' },
          body: csv,
        })
      }

      return route.fallback()
    },
  )

  return state
}
