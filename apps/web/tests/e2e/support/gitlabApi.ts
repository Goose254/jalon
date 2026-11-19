/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import {
  connection,
  emptyDevelopment,
  GITLAB_IDS,
  inDays,
  link,
  type MockAutomation,
  type MockConnection,
  type MockDeadEvent,
  type MockDevelopment,
  type MockGitlabLink,
} from '@tests/e2e/support/gitlabData'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { ME_ID } from '@tests/e2e/support/projectsData'
import { IDS } from '@tests/e2e/support/settingsApi'

export { GITLAB_IDS }

/** Refus à renvoyer pour une route : statut, motif et, pour un 429, rien de plus. */
export type MockFailure = { status: number; reason?: string; extra?: Record<string, unknown> }

/** Ce que le faux serveur GitLab retient : l'état modifiable, les corps reçus et les réglages de scénario. */
export type GitlabApiState = {
  connections: MockConnection[]
  links: MockGitlabLink[]
  /** Santé de chaque lien, par identifiant ; `ok` par défaut */
  health: Record<string, string>
  automations: MockAutomation[]
  deadEvents: MockDeadEvent[]
  /** Panneau de développement de chaque ticket, par numéro ; vide par défaut */
  development: Record<number, MockDevelopment>
  /** Corps JSON reçus, par `MÉTHODE /chemin` (identifiants remplacés par `:id`) */
  sent: Record<string, unknown[]>
  /** Refus à renvoyer, par `MÉTHODE /chemin` ; ils restent jusqu'à ce que le test les retire */
  failures: Record<string, MockFailure>
  /** Le webhook est-il retiré de GitLab quand un lien est supprimé ? */
  hookRemoved: boolean
  /** La resynchronisation répond 429 */
  reconcileLimited: boolean
  /** Permissions d'instance de la personne ; absentes, la session est celle du faux serveur de projets */
  instancePermissions?: string[]
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const refuse = (
  route: Route,
  status: number,
  reason?: string,
  extra: Record<string, unknown> = {},
): Promise<void> =>
  json(
    route,
    { statusCode: status, message: 'Refus', ...(reason === undefined ? {} : { reason }), ...extra },
    status,
  )

const normalize = (path: string): string =>
  path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ':id')
    .replace(/\/issues\/\d+/, '/issues/:n')

/** Départ : deux connexions (une dont le jeton expire bientôt), deux dépôts liés au projet alpha, deux règles, deux événements en échec. */
export const seedGitlab = (): GitlabApiState => {
  const alpha = PROJECT_IDS.alpha
  const app = link(GITLAB_IDS.linkApp, alpha, 'equipe/portail', {
    reconciledAt: inDays(-1),
    syncReleasesIn: true,
  })
  const docs = link(GITLAB_IDS.linkDocs, alpha, 'equipe/documentation', {
    enabled: false,
    gitlabProject: {
      id: 78,
      path: 'equipe/documentation',
      name: 'documentation',
      webUrl: null,
    },
  })

  return {
    connections: [
      connection(GITLAB_IDS.team, "GitLab de l'équipe", {
        linkCount: 2,
        tokenExpiresAt: inDays(12),
      }),
      connection(GITLAB_IDS.partner, 'GitLab partenaire', {
        baseUrl: 'https://git.partenaire.example.com/gitlab',
        tokenHint: 'm9Zt',
        tokenExpiresAt: inDays(-3),
        bot: { id: 52, username: 'robot-partenaire', name: 'Robot partenaire' },
      }),
    ],
    links: [app, docs],
    health: {},
    automations: [
      {
        id: GITLAB_IDS.ruleMerged,
        link: { id: GITLAB_IDS.linkApp, repository: 'equipe/portail' },
        trigger: 'merge_request_merged',
        targetBranchPattern: 'main',
        targetStatus: { id: IDS.done, name: 'Terminé', category: 'done' },
        fromDone: false,
        enabled: true,
        createdAt: '2026-10-03T09:00:00.000Z',
      },
      {
        id: GITLAB_IDS.ruleOpened,
        link: { id: GITLAB_IDS.linkApp, repository: 'equipe/portail' },
        trigger: 'merge_request_opened',
        targetBranchPattern: null,
        targetStatus: { id: IDS.review, name: 'Relecture', category: 'in_progress' },
        fromDone: true,
        enabled: false,
        createdAt: '2026-10-03T09:30:00.000Z',
      },
    ],
    deadEvents: [
      {
        id: GITLAB_IDS.eventA,
        linkId: GITLAB_IDS.linkApp,
        repository: 'equipe/portail',
        kind: 'merge_request',
        receivedAt: '2026-11-15T08:30:00.000Z',
        attempts: 6,
        error: 'gitlab_unreachable',
      },
      {
        id: GITLAB_IDS.eventB,
        linkId: GITLAB_IDS.linkApp,
        repository: 'equipe/portail',
        kind: 'pipeline',
        receivedAt: '2026-11-16T10:00:00.000Z',
        attempts: 1,
        error: 'shape',
      },
    ],
    development: {},
    sent: {},
    failures: {},
    hookRemoved: true,
    reconcileLimited: false,
  }
}

/**
 * Installe le faux serveur du lien GitLab par-dessus ceux des projets, des tickets ou des réglages : seules les
 * routes GitLab lui reviennent, les autres restent à celui qui les a installées avant lui.
 */
export const installGitlabApi = async (
  page: Page,
  over: Partial<GitlabApiState> = {},
): Promise<GitlabApiState> => {
  const state: GitlabApiState = { ...seedGitlab(), ...over }
  let counter = 100
  const next = (prefix: string): string =>
    `${prefix}0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
  const alpha = PROJECT_IDS.alpha

  await page.route(
    (url: URL) =>
      /^\/api\/(admin\/integrations\/gitlab|projects\/[^/]+\/gitlab|projects\/[^/]+\/issues\/\d+\/development)/.test(
        url.pathname,
      ) ||
      (state.instancePermissions !== undefined && url.pathname === '/api/auth/me'),
    async (route: Route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      const shape = `${method} ${normalize(path)}`
      if (body !== null) {
        ;(state.sent[shape] ??= []).push(body)
      }
      const failure = state.failures[shape]
      if (failure !== undefined) {
        return refuse(route, failure.status, failure.reason, failure.extra)
      }
      const id = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(path)?.[1]

      if (path === '/auth/me') {
        return json(route, {
          id: ME_ID,
          email: 'ada.admin@example.com',
          displayName: 'Ada Admin',
          isInstanceAdmin: false,
          signInMethod: 'local',
          instancePermissions: state.instancePermissions,
        })
      }

      // -- Connexions de l'instance --
      if (path.startsWith('/admin/integrations/gitlab/connections')) {
        if (method === 'GET') {
          return json(route, { connections: state.connections })
        }
        const target = state.connections.find((c) => c.id === id)
        if (method === 'DELETE') {
          if (target === undefined) return refuse(route, 404)
          if (target.linkCount > 0) return refuse(route, 409, 'connection_in_use')
          state.connections = state.connections.filter((c) => c !== target)

          return route.fulfill({ status: 204 })
        }
        const url: string = String(body?.['baseUrl'] ?? target?.baseUrl ?? '')
        const token: string | undefined = body?.['token']
        if (body?.['baseUrl'] !== undefined) {
          if (url.startsWith('http://')) return refuse(route, 400, 'address_https_required')
          if (!/^https:\/\//.test(url)) return refuse(route, 400, 'address_invalid')
          if (url.includes('10.0.0.')) return refuse(route, 400, 'address_private_network')
          if (url.includes('down.example.com')) return refuse(route, 502, 'gitlab_unreachable')
          if (target !== undefined && target.linkCount > 0 && url !== target.baseUrl) {
            return refuse(route, 409, 'connection_in_use')
          }
        }
        if (token === 'noscope-token') return refuse(route, 400, 'token_scope_missing')
        if (token === 'rejected-token') return refuse(route, 502, 'gitlab_token_rejected')
        if (method === 'POST') {
          const created = connection(next('c'), String(body?.['name']), {
            baseUrl: url,
            tokenHint: String(token).slice(-4),
          })
          state.connections.push(created)

          return json(route, created, 201)
        }
        if (target === undefined) return refuse(route, 404)
        Object.assign(target, {
          ...(body?.['name'] === undefined ? {} : { name: body['name'] }),
          ...(body?.['baseUrl'] === undefined ? {} : { baseUrl: body['baseUrl'] }),
          ...(token === undefined ? {} : { tokenHint: token.slice(-4) }),
        })

        return json(route, target)
      }

      // -- Panneau de développement d'un ticket --
      const dev =
        /^\/projects\/[^/]+\/issues\/(\d+)\/development(?:\/(branches|merge-requests))?$/.exec(path)
      if (dev) {
        const number = Number(dev[1])
        const panel = (state.development[number] ??= emptyDevelopment())
        const links = state.links.map((l) => ({
          id: l.id,
          repository: l.gitlabProject.path,
          enabled: l.enabled,
          defaultBranch: l.defaultBranch,
        }))
        if (dev[2] === undefined) {
          return json(route, { links, ...panel })
        }
        const target = state.links.find((l) => l.id === (body?.['linkId'] ?? links[0]?.id))
        if (target === undefined) return refuse(route, 409, 'no_link')
        const repository = target.gitlabProject.path
        if (dev[2] === 'branches') {
          if (body?.['name'] === 'alp-2-existe') return refuse(route, 409, 'branch_exists')
          const created = {
            linkId: target.id,
            repository,
            name: String(body?.['name']),
            webUrl: `${target.gitlabProject.webUrl}/-/tree/${body?.['name']}`,
          }
          panel.branches.push({ ...created, deleted: false, lastPushCommits: null, pipeline: null })

          return json(route, { branch: created }, 201)
        }
        if (body?.['sourceBranch'] === 'alp-2-doublon') {
          return refuse(route, 409, 'merge_request_exists')
        }
        const iid = 30 + panel.mergeRequests.length
        const created = {
          linkId: target.id,
          repository,
          iid,
          title: String(body?.['title'] ?? ''),
          state: 'opened',
          sourceBranch: String(body?.['sourceBranch']),
          targetBranch: String(body?.['targetBranch'] ?? target.defaultBranch ?? 'main'),
          webUrl: `${target.gitlabProject.webUrl}/-/merge_requests/${iid}`,
        }
        panel.mergeRequests.push({ ...created, updatedAt: inDays(0), pipeline: null })

        return json(route, { mergeRequest: created }, 201)
      }

      // -- Réglages GitLab d'un projet --
      const area =
        /^\/projects\/[^/]+\/gitlab\/(connections|links|events|automations)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(
          path,
        )
      if (!area) {
        return refuse(route, 404)
      }
      const [, kind, rid, action] = area
      if (kind === 'connections') {
        return json(route, {
          connections: state.connections.map(({ id: cid, name, baseUrl }) => ({
            id: cid,
            name,
            baseUrl,
          })),
        })
      }
      if (kind === 'links') {
        const target = state.links.find((l) => l.id === rid)
        if (rid === undefined) {
          if (method === 'GET') return json(route, { links: state.links })
          const project = String(body?.['project'])
          if (project === 'missing/project') return refuse(route, 409, 'gitlab_project_not_found')
          if (project === 'equipe/portail') return refuse(route, 409, 'gitlab_link_exists')
          if (body?.['webhook'] !== false) {
            const origin = { origin: 'http://10.0.0.5:5180' }
            if (project === 'refused/hook') return refuse(route, 409, 'hook_forbidden')
            if (project === 'blocked/local') {
              return refuse(route, 409, 'hook_url_rejected', { ...origin, cause: 'local_address' })
            }
            if (project === 'blocked/unresolved') {
              return refuse(route, 409, 'hook_url_rejected', {
                ...origin,
                cause: 'unresolved_host',
              })
            }
            if (project === 'blocked/invalid') {
              return refuse(route, 409, 'hook_url_rejected', { ...origin, cause: 'invalid_url' })
            }
            if (project === 'blocked/other') {
              return refuse(route, 409, 'hook_url_rejected', { ...origin, cause: 'other' })
            }
            if (project === 'local/origin') {
              return refuse(route, 409, 'app_origin_unreachable', {
                origin: 'http://localhost:5180',
              })
            }
          }
          if (project === 'down/repo') return refuse(route, 502, 'gitlab_unreachable')
          const owner =
            state.connections.find((c) => c.id === body?.['connectionId']) ?? state.connections[0]!
          const created = link(next('d'), alpha, project, {
            connection: { id: owner.id, name: owner.name, baseUrl: owner.baseUrl },
            webhook: body?.['webhook'] !== false,
            syncReleasesIn: body?.['syncReleasesIn'] === true,
            syncReleasesOut: body?.['syncReleasesOut'] === true,
          })
          state.links.push(created)

          return json(route, created, 201)
        }
        if (target === undefined) return refuse(route, 404)
        if (action === 'health') {
          return json(route, {
            state: state.health[target.id] ?? (target.webhook ? 'ok' : 'no_webhook'),
          })
        }
        if (action === 'reconcile') {
          if (state.reconcileLimited) return refuse(route, 429)
          target.reconciledAt = inDays(0)

          return json(route, {
            mergeRequests: 3,
            tags: 1,
            ...(target.webhook ? {} : { branches: 2, commits: 4 }),
            since: inDays(-7),
          })
        }
        if (action === 'register-webhook') {
          if (target.webhook) return refuse(route, 409, 'webhook_exists')
          target.webhook = true

          return json(route, target)
        }
        if (method === 'PATCH') {
          Object.assign(target, body)

          return json(route, target)
        }
        state.links = state.links.filter((l) => l !== target)

        return json(route, { hookRemoved: state.hookRemoved })
      }
      if (kind === 'events') {
        if (action === 'replay') {
          const event = state.deadEvents.find((e) => e.id === rid)
          if (event === undefined) return refuse(route, 404)
          state.deadEvents = state.deadEvents.filter((e) => e !== event)

          return json(route, { id: event.id, state: 'pending' })
        }

        return json(route, { events: state.deadEvents })
      }

      // Règles d'automatisation
      const links = state.links.map((l) => ({
        id: l.id,
        repository: l.gitlabProject.path,
        enabled: l.enabled,
        webhook: l.webhook,
      }))
      if (method === 'GET') {
        return json(route, { automations: state.automations, links })
      }
      const rule = state.automations.find((a) => a.id === rid)
      if (method === 'DELETE') {
        if (rule === undefined) return refuse(route, 404)
        state.automations = state.automations.filter((a) => a !== rule)

        return route.fulfill({ status: 204 })
      }
      const status = [
        { id: IDS.todo, name: 'À faire', category: 'todo' },
        { id: IDS.doing, name: 'En cours', category: 'in_progress' },
        { id: IDS.review, name: 'Relecture', category: 'in_progress' },
        { id: IDS.done, name: 'Terminé', category: 'done' },
      ].find((s) => s.id === body?.['targetStatusId'])
      if (method === 'POST') {
        const owner = links.find((l) => l.id === body?.['linkId'])
        if (owner === undefined || status === undefined)
          return refuse(route, 409, 'automation_invalid')
        const created: MockAutomation = {
          id: next('e'),
          link: { id: owner.id, repository: owner.repository },
          trigger: body?.['trigger'],
          targetBranchPattern: body?.['targetBranchPattern'] ?? null,
          targetStatus: status as MockAutomation['targetStatus'],
          fromDone: body?.['fromDone'] === true,
          enabled: body?.['enabled'] !== false,
          createdAt: inDays(0),
        }
        state.automations.push(created)

        return json(route, created, 201)
      }
      if (rule === undefined) return refuse(route, 404)
      const { targetStatusId: _ignored, ...rest } = body ?? {}
      Object.assign(rule, rest, status === undefined ? {} : { targetStatus: status })

      return json(route, rule)
    },
  )

  return state
}
