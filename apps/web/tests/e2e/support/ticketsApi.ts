/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import { listIssues } from '@tests/e2e/support/issueList'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { installReleasesApi, type ReleasesApiState } from '@tests/e2e/support/releasesApi'
import { installTemplatesApi } from '@tests/e2e/support/templatesApi'
import {
  FIELDS,
  seedOtherIssues,
  PEOPLE,
  seedIssues,
  statusRef,
  STATUS_IDS,
  typeRef,
  WORKFLOW,
  type MockDoc,
  type MockIssue,
} from '@tests/e2e/support/ticketsData'

type Person = { id: string; displayName: string }
type MockComment = {
  id: string
  author: Person | null
  /** Règle d'automatisation qui a écrit le commentaire, sans auteur */
  origin?: { kind: 'rule'; rule: { id: string; name: string } }
  body: MockDoc
  createdAt: string
  editedAt: string | null
}
type MockAttachment = {
  id: string
  fileName: string
  contentType: string
  size: number
  sha256: string
  uploader: Person
  createdAt: string
}
type MockLink = {
  id: string
  type: string
  relation: string
  targetNumber: number | null
  createdAt: string
}
type MockChange = {
  id: string
  field: string
  before: unknown
  after: unknown
  actor: Person | null
  /** Règle d'automatisation ou récurrence à l'origine du changement */
  origin?:
    | { kind: 'rule'; rule: { id: string; name: string } }
    | { kind: 'recurrence'; recurrence: { id: string; name: string } }
  createdAt: string
}

/** Ce que le faux serveur de tickets retient : les tickets et leurs dépendances, les corps reçus et les réglages de scénario. */
export type TicketsApiState = {
  issues: MockIssue[]
  /** Tickets des autres projets, que seule la liste sur tous les projets montre */
  otherIssues: MockIssue[]
  comments: Record<number, MockComment[]>
  attachments: Record<number, MockAttachment[]>
  links: Record<number, MockLink[]>
  history: Record<number, MockChange[]>
  /** Tickets créés par une récurrence, par numéro : leur ligne de création n'a pas d'auteur */
  recurring: Record<number, { id: string; name: string }>
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** Le prochain PATCH échoue en `stale` : un autre auteur a changé le titre entre-temps */
  staleNext: boolean
  /** Clés de tickets que la personne ne peut pas lire, pour les liens */
  hiddenKeys: string[]
  /** Nombre maximal de pièces jointes ; le dépasser donne `attachment_limit` */
  attachmentLimit: number
  /** Versions et sprints que `fixVersionId` et `sprintId` peuvent désigner */
  planningRefs: {
    versions: { id: string; name: string; state: 'unreleased' | 'released' | 'archived' }[]
    sprints: { id: string; name: string; state: 'planned' | 'active' | 'closed' }[]
  }
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const refuse = (route: Route, status: number, reason?: string, extra: object = {}): Promise<void> =>
  json(
    route,
    { statusCode: status, message: 'Refus', ...(reason === undefined ? {} : { reason }), ...extra },
    status,
  )

const PNG: Buffer = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const RELATION: Record<string, [string, string]> = {
  blocks: ['blocks', 'blocked_by'],
  relates: ['relates', 'relates'],
  duplicates: ['duplicates', 'duplicated_by'],
}

/** Installe un faux serveur de tickets par-dessus celui des projets : les routes qui ne sont pas des tickets lui sont rendues. */
export const installTicketsApi = async (
  page: Page,
  over: Partial<TicketsApiState> = {},
): Promise<TicketsApiState> => {
  const projectId: string = PROJECT_IDS.alpha
  const state: TicketsApiState = {
    issues: seedIssues(projectId, 'ALP'),
    otherIssues: seedOtherIssues(),
    comments: {},
    attachments: {},
    links: {},
    history: {},
    recurring: {},
    sent: {},
    staleNext: false,
    hiddenKeys: [],
    attachmentLimit: 50,
    planningRefs: { versions: [], sprints: [] },
    ...over,
  }
  // Le formulaire de création lit les modèles du projet : sans scénario, il n'y en a aucun.
  await installTemplatesApi(page)
  let counter = 100
  const next = (prefix: string): string =>
    `${prefix}0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
  const find = (number: number): MockIssue | undefined =>
    state.issues.find((i) => i.number === number)
  const log = (number: number, field: string, before: unknown, after: unknown): void => {
    ;(state.history[number] ??= []).push({
      id: next('9'),
      field,
      before,
      after,
      actor: PEOPLE.ada,
      createdAt: '2026-11-17T09:00:00.000Z',
    })
  }
  const touch = (target: MockIssue): void => {
    target.version += 1
    target.updatedAt = '2026-11-17T10:00:00.000Z'
  }

  await page.route(
    (url: URL) =>
      /^\/api(\/issues(\/|$)|\/projects\/[^/]+\/(workflow|fields|issues))/.test(url.pathname),
    async (route: Route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const isMultipart = (request.headers()['content-type'] ?? '').startsWith('multipart/')
      const body = raw === null || isMultipart ? null : (JSON.parse(raw) as Record<string, any>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
      }

      if (path === '/issues' && method === 'GET') {
        return json(
          route,
          listIssues([...state.issues, ...state.otherIssues], url.searchParams, true, 'created'),
        )
      }
      const byKey = /^\/issues\/([A-Z0-9-]+)$/.exec(path)
      if (byKey) {
        const found = state.issues.find((i) => i.key === byKey[1])

        return found === undefined || state.hiddenKeys.includes(found.key)
          ? refuse(route, 404)
          : json(route, found)
      }
      const match =
        /^\/projects\/([^/]+)\/(workflow|fields|issues)(?:\/(\d+))?(?:\/([a-z]+))?(?:\/([^/]+))?(?:\/(content))?$/.exec(
          path,
        )
      if (!match || match[1] !== projectId) {
        return refuse(route, 404)
      }
      const [, , area, numberText, sub, subId] = match
      if (area === 'workflow') {
        return json(route, WORKFLOW)
      }
      if (area === 'fields') {
        return json(route, { fields: FIELDS })
      }

      if (numberText === undefined) {
        if (method === 'POST') {
          const required = FIELDS.filter(
            (f) => f.required && (f.typeIds.length === 0 || f.typeIds.includes(body!['typeId'])),
          ).filter((f) => body!['custom']?.[f.key] === undefined)
          if (required.length > 0) {
            return refuse(route, 409, 'required_field_missing', {
              fields: required.map((f) => f.key),
            })
          }
          const number = Math.max(...state.issues.map((i) => i.number)) + 1
          const created: MockIssue = {
            ...seedIssues(projectId, 'ALP')[2]!,
            id: next('8'),
            key: `ALP-${number}`,
            number,
            title: body!['title'],
            type: typeRef(body!['typeId']),
            status: statusRef(STATUS_IDS.todo),
            priority: body!['priority'] ?? 'medium',
            description: body!['description'] ?? null,
            assignee:
              Object.values(PEOPLE).find((person) => person.id === body!['assigneeId']) ?? null,
            custom: body!['custom'] ?? {},
            labels: body!['labels'] ?? [],
            dueDate: body!['dueDate'] ?? null,
            points: body!['points'] ?? null,
            fixVersion:
              state.planningRefs.versions.find((v) => v.id === body!['fixVersionId']) ?? null,
            sprint: state.planningRefs.sprints.find((v) => v.id === body!['sprintId']) ?? null,
          }
          state.issues.unshift(created)

          return json(route, created, 201)
        }
        return json(route, listIssues(state.issues, url.searchParams, false, 'number'))
      }

      const target = find(Number(numberText))
      if (target === undefined) {
        return refuse(route, 404)
      }
      const n = target.number
      if (sub === undefined) {
        if (method === 'DELETE') {
          state.issues = state.issues.filter((i) => i !== target)

          return route.fulfill({ status: 204 })
        }
        if (method === 'PATCH') {
          if (state.staleNext || body!['version'] !== target.version) {
            if (state.staleNext) {
              state.staleNext = false
              target.title = 'Titre changé ailleurs'
              touch(target)
            }

            return refuse(route, 409, 'stale', { current: target })
          }
          for (const [field, value] of Object.entries(body!)) {
            if (field === 'version') continue
            const before = (target as any)[field === 'assigneeId' ? 'assignee' : field]
            if (field === 'assigneeId') {
              target.assignee =
                value === null
                  ? null
                  : (Object.values(PEOPLE).find((person) => person.id === value) ?? PEOPLE.ada)
            } else if (field === 'typeId') {
              target.type = typeRef(value as string)
            } else if (field === 'parentId') {
              target.parent = null
            } else if (field === 'custom') {
              target.custom = { ...target.custom, ...(value as object) }
            } else if (field === 'fixVersionId' || field === 'sprintId') {
              const sprint = field === 'sprintId'
              const refs = sprint ? state.planningRefs.sprints : state.planningRefs.versions
              const found = refs.find((ref) => ref.id === value) ?? null
              const kept = sprint ? target.sprint : target.fixVersion
              if (sprint) {
                target.sprint = found as MockIssue['sprint']
              } else {
                target.fixVersion = found as MockIssue['fixVersion']
              }
              log(
                n,
                sprint ? 'sprint' : 'fixVersion',
                kept === null ? null : { id: kept.id, name: kept.name },
                found === null ? null : { id: found.id, name: found.name },
              )
              continue
            } else {
              ;(target as any)[field] = value
            }
            log(n, field === 'assigneeId' ? 'assignee' : field, before, value)
          }
          touch(target)
        }

        return json(route, target)
      }

      if (sub === 'transitions') {
        if (method === 'POST') {
          const to = WORKFLOW.statuses.find((s) => s.id === body!['transitionId'])!
          log(
            n,
            'status',
            { id: target.status.id, name: target.status.name },
            { id: to.id, name: to.name },
          )
          target.status = statusRef(to.id)
          touch(target)

          return json(route, target)
        }
        const names: Record<string, string> = {
          [STATUS_IDS.todo]: 'Rouvrir',
          [STATUS_IDS.doing]: 'Démarrer',
          [STATUS_IDS.done]: 'Terminer',
        }

        return json(route, {
          transitions: WORKFLOW.statuses
            .filter((s) => s.id !== target.status.id)
            .map((s) => ({ id: s.id, name: names[s.id], toStatus: statusRef(s.id) })),
        })
      }
      if (sub === 'history') {
        return json(route, {
          changes: [
            {
              id: next('9'),
              field: 'created',
              before: null,
              after: {},
              ...(state.recurring[n] === undefined
                ? { actor: PEOPLE.ada }
                : { actor: null, origin: { kind: 'recurrence', recurrence: state.recurring[n] } }),
              createdAt: target.createdAt,
            },
            ...(state.history[n] ?? []),
          ],
          nextCursor: null,
        })
      }
      if (sub === 'comments') {
        const list = (state.comments[n] ??= [])
        if (method === 'GET') {
          return json(route, { comments: list, nextCursor: null })
        }
        if (method === 'POST') {
          const comment = {
            id: next('a'),
            author: PEOPLE.ada,
            body: body!['body'],
            createdAt: '2026-11-17T09:30:00.000Z',
            editedAt: null,
          }
          list.push(comment)
          target.commentCount = list.length

          return json(route, comment, 201)
        }
        const comment = list.find((c) => c.id === subId)
        if (comment === undefined) return refuse(route, 404)
        if (method === 'PATCH') {
          comment.body = body!['body']
          comment.editedAt = '2026-11-17T09:45:00.000Z'

          return json(route, comment)
        }
        state.comments[n] = list.filter((c) => c !== comment)
        target.commentCount = state.comments[n]!.length

        return route.fulfill({ status: 204 })
      }
      if (sub === 'attachments') {
        const list = (state.attachments[n] ??= [])
        if (method === 'GET' && match[6] === 'content') {
          return route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
        }
        if (method === 'GET') {
          return json(route, { attachments: list })
        }
        if (method === 'POST') {
          if (list.length >= state.attachmentLimit) {
            return refuse(route, 409, 'attachment_limit')
          }
          const head = request.postDataBuffer()?.toString('latin1') ?? ''
          const fileName = /filename="([^"]+)"/.exec(head)?.[1] ?? 'fichier.bin'
          const added: MockAttachment = {
            id: next('b'),
            fileName,
            contentType: /\.png$/.test(fileName) ? 'image/png' : 'application/pdf',
            size: 2048,
            sha256: 'a'.repeat(64),
            uploader: PEOPLE.ada,
            createdAt: '2026-11-17T09:50:00.000Z',
          }
          list.push(added)
          target.attachmentCount = list.length

          return json(route, added, 201)
        }
        state.attachments[n] = list.filter((a) => a.id !== subId)
        target.attachmentCount = state.attachments[n]!.length

        return route.fulfill({ status: 204 })
      }
      if (sub === 'links') {
        const list = (state.links[n] ??= [])
        if (method === 'POST') {
          const other = state.issues.find((i) => i.key === body!['targetKey'])
          if (other === undefined || state.hiddenKeys.includes(other.key)) return refuse(route, 404)
          if (list.some((l) => l.targetNumber === other.number && l.type === body!['type'])) {
            return refuse(route, 409, 'link_exists')
          }
          const added: MockLink = {
            id: next('c'),
            type: body!['type'],
            relation: RELATION[body!['type']]![0],
            targetNumber: other.number,
            createdAt: '2026-11-17T09:55:00.000Z',
          }
          list.push(added)
          target.linkCount = list.length

          return json(route, toLinkView(added), 201)
        }
        if (method === 'DELETE') {
          state.links[n] = list.filter((l) => l.id !== subId)
          target.linkCount = state.links[n]!.length

          return route.fulfill({ status: 204 })
        }

        return json(route, { links: list.map(toLinkView) })
      }
      if (sub === 'watchers') {
        target.watching = method === 'POST'
        target.watcherCount = Math.max(0, target.watcherCount + (method === 'POST' ? 1 : -1))

        return method === 'POST' ? json(route, PEOPLE.ada) : route.fulfill({ status: 204 })
      }

      return refuse(route, 404)
    },
  )

  const toLinkView = (link: MockLink) => {
    const other = state.issues.find((i) => i.number === link.targetNumber)

    return {
      id: link.id,
      type: link.type,
      relation: link.relation,
      issue:
        other === undefined || state.hiddenKeys.includes(other.key)
          ? { visible: false }
          : {
              visible: true,
              key: other.key,
              title: other.title,
              projectId,
              number: other.number,
              status: other.status,
            },
      createdAt: link.createdAt,
    }
  }

  return state
}

/** Permissions d'un membre qui travaille sur les tickets. */
export const WORKER_PERMISSIONS: string[] = [
  'project.read',
  'project.settings.manage',
  'issue.create',
  'issue.edit.any',
  'issue.transition',
  'issue.assign',
  'issue.delete',
  'issue.comment',
  'issue.comment.moderate',
  'issue.attach',
]

/** Faux serveurs de projets et de tickets ensemble, la personne connectée ayant les permissions données sur le projet. */
export const installTicketScreens = async (
  page: Page,
  permissions: string[] = WORKER_PERMISSIONS,
  over: Partial<TicketsApiState> = {},
): Promise<TicketsApiState> => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { category: 'Interne', permissions }),
    ],
  })

  return installTicketsApi(page, over)
}

/** Permissions d'un membre qui gère aussi les versions et les sprints. */
export const PLANNER_PERMISSIONS: string[] = [
  ...WORKER_PERMISSIONS,
  'project.versions.manage',
  'sprint.manage',
]

/**
 * Faux serveurs de projets, de tickets et de planification ensemble : les versions, les epics, la feuille de route
 * et les sprints du projet, la personne connectée ayant les permissions données.
 */
export const installPlanningScreens = async (
  page: Page,
  permissions: string[] = PLANNER_PERMISSIONS,
  sprintsEnabled: boolean = true,
): Promise<{ tickets: TicketsApiState; releases: ReleasesApiState }> => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        category: 'Interne',
        permissions,
        sprintsEnabled,
      }),
    ],
  })
  const releases = await installReleasesApi(page)
  const tickets = await installTicketsApi(page, {
    planningRefs: {
      versions: releases.versions.map(({ id, name, state }) => ({ id, name, state })),
      sprints: releases.sprints,
    },
  })

  return { tickets, releases }
}
