/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Page, Route } from '@playwright/test'

import {
  ACCOUNT_IDS,
  DELIVERY_IDS,
  WEBHOOK_IDS,
  account,
  delivery,
  grant,
  inDays,
  token,
  webhook,
  type MockAccount,
  type MockDelivery,
  type MockGrant,
  type MockToken,
  type MockWebhook,
} from '@tests/e2e/support/integrationsData'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { ME_ID } from '@tests/e2e/support/projectsData'

export { ACCOUNT_IDS, DELIVERY_IDS, WEBHOOK_IDS }

/** Valeur complète du jeton que le faux serveur sert à la création : elle ne doit jamais rester dans la page. */
export const SECRET_TOKEN = 'jln_TESTONLYtokenValue0123456789abcdefghijklmnopqrstu9fKq'

/** Secret de signature que le faux serveur sert à la création et à la rotation d'un webhook. */
export const SECRET_WEBHOOK = 'whsec_TESTONLYsigningSecret0123456789abcdefghijklm'

/** Refus à renvoyer pour une route : statut et motif. */
export type MockFailure = { status: number; reason?: string }

/** Ce que le faux serveur des intégrations retient : l'état modifiable, les corps reçus et les réglages de scénario. */
export type IntegrationsApiState = {
  accounts: MockAccount[]
  grants: Record<string, MockGrant[]>
  tokens: Record<string, MockToken[]>
  destinations: { id: string; host: string; createdAt: string }[]
  webhooks: Record<string, MockWebhook[]>
  deliveries: Record<string, MockDelivery[]>
  /** Webhooks que la destination retirée désactive, par hôte */
  disabledByHost: Record<string, number>
  /** Corps JSON reçus, par `MÉTHODE /chemin` (identifiants remplacés par `:id`) */
  sent: Record<string, unknown[]>
  /** Refus à renvoyer, par `MÉTHODE /chemin` ; ils restent jusqu'à ce que le test les retire */
  failures: Record<string, MockFailure>
  /** Permissions d'instance de la personne */
  instancePermissions: string[]
  /** Nombre de requêtes reçues, par `MÉTHODE /chemin` */
  calls: Record<string, number>
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const refuse = (route: Route, status: number, reason?: string): Promise<void> =>
  json(
    route,
    { statusCode: status, message: 'Refus', ...(reason === undefined ? {} : { reason }) },
    status,
  )

const normalize = (path: string): string =>
  path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ':id')
    .replace(/\/(grants|tokens)\/[^/]+$/, '/$1/:id')

/** Départ : deux comptes (un actif aux jetons variés, un désactivé), des accords, des destinations et deux webhooks du projet alpha. */
export const seedIntegrations = (): IntegrationsApiState => ({
  accounts: [
    account(ACCOUNT_IDS.bot, 'Robot de livraison', {
      description: 'Ferme les tickets depuis la CI.',
    }),
    account(ACCOUNT_IDS.old, 'Ancien connecteur', { active: false, description: '' }),
  ],
  grants: {
    [ACCOUNT_IDS.bot]: [
      grant('g1', 'project-member', 'Membre', {
        roleId: 'r-pmember',
        project: { id: PROJECT_IDS.alpha, key: 'ALP', name: 'Refonte du portail' },
      }),
      grant('g2', 'space-viewer', 'Lecteur', {
        roleId: 'r-sview',
        space: { id: '60000000-0000-4000-8000-000000000001', key: 'WIKI', name: 'Wiki interne' },
      }),
    ],
    [ACCOUNT_IDS.old]: [],
  },
  tokens: {
    [ACCOUNT_IDS.bot]: [
      token('t1', 'ci-principale', {
        expiresAt: inDays(12),
        lastUsedAt: inDays(-1),
        lastUsedIp: '203.0.113.9',
      }),
      token('t2', 'ci-lecture', {
        expiresAt: inDays(200),
        narrowing: { permissions: ['project.read', 'issue.create'], projects: [PROJECT_IDS.alpha] },
      }),
      token('t3', 'ancienne', { expiresAt: inDays(-5), state: 'expired' }),
      token('t4', 'perdue', { expiresAt: inDays(100), state: 'revoked' }),
    ],
    [ACCOUNT_IDS.old]: [],
  },
  destinations: [
    {
      id: '70000000-0000-4000-8000-000000000001',
      host: 'hooks.example.com',
      createdAt: '2026-10-01T09:00:00.000Z',
    },
    {
      id: '70000000-0000-4000-8000-000000000002',
      host: '*.chat.example.com',
      createdAt: '2026-10-02T09:00:00.000Z',
    },
  ],
  webhooks: {
    [PROJECT_IDS.alpha]: [
      webhook(WEBHOOK_IDS.live, 'Pont de discussion', 'https://hooks.example.com/jalon/alpha', {
        events: [
          'issue.created',
          'issue.updated',
          'issue.transitioned',
          'issue.commented',
          'page.created',
        ],
      }),
      webhook(WEBHOOK_IDS.auto, 'Tableau de bord', 'https://stats.example.com/in', {
        events: ['version.released'],
        enabled: false,
        disabledReason: 'consecutive_failures',
        disabledAt: '2026-11-10T08:00:00.000Z',
      }),
      webhook(WEBHOOK_IDS.hand, 'Essai manuel', 'https://hooks.example.com/essai', {
        events: ['page.archived'],
        enabled: false,
      }),
    ],
  },
  deliveries: {
    [WEBHOOK_IDS.live]: [
      delivery(DELIVERY_IDS.done, 'issue.created', 'done', {
        responseStatus: 204,
        durationMs: 120,
        attempts: 1,
      }),
      delivery(DELIVERY_IDS.dead, 'issue.updated', 'dead', {
        responseStatus: 503,
        durationMs: 3010,
        attempts: 8,
        error: 'http_503',
      }),
      delivery(DELIVERY_IDS.pending, 'issue.commented', 'pending', {
        attempts: 2,
        error: 'timeout',
        nextAttemptAt: inDays(0.01),
      }),
      delivery(DELIVERY_IDS.skipped, 'page.created', 'skipped', { error: 'page_restricted' }),
    ],
    [WEBHOOK_IDS.auto]: [],
  },
  disabledByHost: { 'hooks.example.com': 2 },
  sent: {},
  failures: {},
  calls: {},
  instancePermissions: ['instance.service_accounts.manage', 'instance.integrations.manage'],
})

/** Rôles de l'instance pour les accords : un rôle d'instance, qui ne doit jamais être proposé, et des rôles de projet et d'espace. */
const ROLES = [
  {
    id: 'r-instance',
    slug: 'instance-admin',
    name: 'Admin',
    scope: 'instance',
    isSystem: true,
    keys: ['instance.users.manage'],
    grantCount: 1,
  },
  {
    id: 'r-pmember',
    slug: 'project-member',
    name: 'Membre',
    scope: 'project',
    isSystem: true,
    keys: ['project.read', 'issue.create', 'issue.comment'],
    grantCount: 2,
  },
  {
    id: 'r-padmin',
    slug: 'project-admin',
    name: 'Admin',
    scope: 'project',
    isSystem: true,
    keys: ['project.read', 'issue.create', 'project.webhooks.manage'],
    grantCount: 1,
  },
  {
    id: 'r-sview',
    slug: 'space-viewer',
    name: 'Lecteur',
    scope: 'space',
    isSystem: true,
    keys: ['page.read'],
    grantCount: 1,
  },
]

const SPACES = [
  {
    id: '60000000-0000-4000-8000-000000000001',
    key: 'WIKI',
    name: 'Wiki interne',
    description: '',
    projectId: null,
    archivedAt: null,
    createdAt: '2026-05-01T09:00:00.000Z',
    permissions: ['page.read'],
  },
  {
    id: '60000000-0000-4000-8000-000000000002',
    key: 'ALPKB',
    name: 'Base du portail',
    description: '',
    projectId: PROJECT_IDS.alpha,
    archivedAt: null,
    createdAt: '2026-05-01T09:00:00.000Z',
    permissions: ['page.read'],
  },
]

/**
 * Installe le faux serveur des intégrations par-dessus ceux des projets : comptes de service, destinations des
 * webhooks, webhooks d'un projet, rôles et espaces. Les autres routes restent à celui qui les a installées avant lui.
 */
export const installIntegrationsApi = async (
  page: Page,
  over: Partial<IntegrationsApiState> = {},
): Promise<IntegrationsApiState> => {
  const state: IntegrationsApiState = { ...seedIntegrations(), ...over }
  let counter = 200
  const next = (prefix: string): string =>
    `${prefix}0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`

  await page.route(
    (url: URL) =>
      /^\/api\/(admin\/(service-accounts|integrations\/webhook-destinations)|projects\/[^/]+\/webhooks|spaces$)/.test(
        url.pathname,
      ) || url.pathname === '/api/auth/me',
    async (route: Route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api', '')
      const method = request.method()
      const raw = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, any>)
      const shape = `${method} ${normalize(path)}`
      state.calls[shape] = (state.calls[shape] ?? 0) + 1
      if (body !== null) {
        ;(state.sent[shape] ??= []).push(body)
      }
      const failure = state.failures[shape]
      if (failure !== undefined) {
        return refuse(route, failure.status, failure.reason)
      }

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
      if (path === '/spaces') {
        return json(route, { spaces: SPACES })
      }

      const destinations = /^\/admin\/integrations\/webhook-destinations(?:\/([^/]+))?$/.exec(path)
      if (destinations) {
        return destinationsRoute(route, state, method, body, destinations[1], next)
      }
      const webhooks =
        /^\/projects\/([^/]+)\/webhooks(?:\/([^/]+))?(?:\/([^/]+))?(?:\/([^/]+))?(?:\/replay)?$/.exec(
          path,
        )
      if (webhooks) {
        return webhooksRoute(route, state, method, body, webhooks, next)
      }

      return accountsRoute(route, state, method, body, path, new URL(request.url()), next)
    },
  )

  return state
}

const destinationsRoute = (
  route: Route,
  state: IntegrationsApiState,
  method: string,
  body: Record<string, any> | null,
  id: string | undefined,
  next: (prefix: string) => string,
): Promise<void> => {
  if (method === 'GET') {
    return json(route, { destinations: state.destinations })
  }
  if (method === 'POST') {
    const host = String(body?.['host'] ?? '')
    if (host.includes('10.0.')) return refuse(route, 400, 'host_private_network')
    if (/\s|\/|^\*\.?$|^\*\.[a-z]+$/.test(host) || host.includes('**'))
      return refuse(route, 400, 'host_invalid')
    if (state.destinations.some((d) => d.host === host))
      return refuse(route, 409, 'destination_exists')
    const created = { id: next('7'), host, createdAt: '2026-11-18T09:00:00.000Z' }
    state.destinations.push(created)

    return json(route, created, 201)
  }
  const target = state.destinations.find((d) => d.id === id)
  if (target === undefined) return refuse(route, 404)
  state.destinations = state.destinations.filter((d) => d !== target)

  return json(route, { disabledWebhooks: state.disabledByHost[target.host] ?? 0 })
}

const webhooksRoute = (
  route: Route,
  state: IntegrationsApiState,
  method: string,
  body: Record<string, any> | null,
  match: RegExpExecArray,
  next: (prefix: string) => string,
): Promise<void> => {
  const [full, projectId = '', webhookId, sub, deliveryId] = match
  const list = (state.webhooks[projectId] ??= [])
  if (webhookId === undefined) {
    if (method === 'GET') return json(route, { webhooks: list })
    if (list.length >= 20) return refuse(route, 409, 'webhook_limit')
    const url = String(body?.['url'] ?? '')
    if (url.startsWith('http://')) return refuse(route, 400, 'url_https_required')
    if (!/^https:\/\//.test(url) || url.includes('@') || url.includes('#')) {
      return refuse(route, 400, 'url_invalid')
    }
    if (url.includes('10.0.0.')) return refuse(route, 400, 'url_private_network')
    if (!url.includes('example.com')) return refuse(route, 400, 'host_not_allowed')
    const created = webhook(next('8'), String(body?.['name']), url, {
      events: body?.['events'],
      enabled: body?.['enabled'] !== false,
    })
    list.push(created)

    return json(route, { ...created, secret: SECRET_WEBHOOK }, 201)
  }
  const target = list.find((w) => w.id === webhookId)
  if (target === undefined) return refuse(route, 404)
  if (sub === undefined) {
    if (method === 'DELETE') {
      state.webhooks[projectId] = list.filter((w) => w !== target)

      return route.fulfill({ status: 204 })
    }
    const url = body?.['url']
    if (typeof url === 'string' && !url.includes('example.com'))
      return refuse(route, 400, 'host_not_allowed')
    Object.assign(target, body ?? {})
    if (body?.['enabled'] === true) {
      target.disabledReason = null
      target.disabledAt = null
    }

    return json(route, target)
  }
  if (sub === 'rotate-secret') return json(route, { ...target, secret: SECRET_WEBHOOK })
  if (sub === 'test') {
    if (!target.enabled) return refuse(route, 409, 'webhook_disabled')
    ;(state.deliveries[target.id] ??= []).unshift(
      delivery(next('d'), 'webhook.test', 'pending', { attempts: 0 }),
    )

    return json(route, { id: next('d') }, 202)
  }
  const deliveries = (state.deliveries[target.id] ??= [])
  if (sub === 'deliveries' && deliveryId === undefined && !full.endsWith('/replay')) {
    return json(route, { deliveries })
  }
  const item = deliveries.find((d) => d.id === deliveryId)
  if (item === undefined) return refuse(route, 404)
  if (!target.enabled) return refuse(route, 409, 'webhook_disabled')
  if (item.state !== 'dead') return refuse(route, 409, 'delivery_not_dead')
  item.state = 'pending'
  item.error = null

  return json(route, { id: item.id, state: 'pending' })
}

const accountsRoute = (
  route: Route,
  state: IntegrationsApiState,
  method: string,
  body: Record<string, any> | null,
  path: string,
  url: URL,
  next: (prefix: string) => string,
): Promise<void> => {
  const match =
    /^\/admin\/service-accounts(?:\/([^/]+))?(?:\/(grants|tokens|deactivate|reactivate))?(?:\/([^/]+))?$/.exec(
      path,
    )
  if (!match) return refuse(route, 404)
  const [, id, sub, childId] = match
  if (path === '/admin/service-accounts/grantable-roles') {
    return json(route, {
      roles: ROLES.filter((r) => r.scope !== 'instance').map(
        ({ id: roleId, slug, name, scope, isSystem }) => ({
          id: roleId,
          slug,
          name,
          scope,
          isSystem,
        }),
      ),
    })
  }
  const view = (a: MockAccount) => {
    const tokens = state.tokens[a.id] ?? []
    const active = tokens.filter((t) => t.state === 'active')
    const used = tokens.map((t) => t.lastUsedAt).filter((d): d is string => d !== null)

    return {
      ...a,
      activeTokenCount: active.length,
      grantCount: (state.grants[a.id] ?? []).length,
      nextTokenExpiry: active.map((t) => t.expiresAt).sort()[0] ?? null,
      lastUsedAt: used.sort().at(-1) ?? null,
    }
  }
  const detail = (a: MockAccount) => ({
    ...view(a),
    effectiveKeys: [
      ...new Set(
        (state.grants[a.id] ?? []).flatMap(
          (g) => ROLES.find((r) => r.id === g.role.id)?.keys ?? [],
        ),
      ),
    ].sort(),
  })
  if (id === undefined) {
    if (method === 'GET') return json(route, { serviceAccounts: state.accounts.map(view) })
    const created = account(next('a'), String(body?.['name']), {
      description: String(body?.['description'] ?? ''),
    })
    state.accounts.push(created)
    state.grants[created.id] = []
    state.tokens[created.id] = []

    return json(route, view(created), 201)
  }
  const target = state.accounts.find((a) => a.id === id)
  if (target === undefined) return refuse(route, 404)
  if (sub === undefined) {
    if (method === 'GET') return json(route, detail(target))
    if (method === 'PATCH') {
      Object.assign(target, body ?? {})

      return json(route, view(target))
    }
    const active = (state.tokens[id!] ?? []).filter((t) => t.state === 'active')
    if (active.length > 0 && url.searchParams.get('force') !== 'true')
      return refuse(route, 409, 'tokens_active')
    state.accounts = state.accounts.filter((a) => a !== target)

    return route.fulfill({ status: 204 })
  }
  if (sub === 'deactivate' || sub === 'reactivate') {
    target.active = sub === 'reactivate'

    return json(route, view(target))
  }
  if (sub === 'grants') {
    const list = (state.grants[id!] ??= [])
    if (method === 'GET') return json(route, { grants: list })
    if (method === 'DELETE') {
      state.grants[id!] = list.filter((g) => g.id !== childId)

      return route.fulfill({ status: 204 })
    }
    if (!target.active) return refuse(route, 409, 'inactive_user')
    if (body?.['role'] === 'r-padmin') return refuse(route, 403)
    if (
      list.some(
        (g) =>
          g.role.id === body?.['role'] &&
          (g.project?.id ?? g.space?.id) === (body?.['projectId'] ?? body?.['spaceId']),
      )
    ) {
      return refuse(route, 409, 'already_granted')
    }
    const role = ROLES.find((r) => r.id === body?.['role'])!
    const created = grant(next('g'), role.slug, role.name, {
      roleId: role.id,
      ...(body?.['projectId'] === undefined
        ? { space: { id: String(body?.['spaceId']), key: 'WIKI', name: 'Wiki interne' } }
        : { project: { id: String(body?.['projectId']), key: 'ALP', name: 'Refonte du portail' } }),
    })
    list.push(created)

    return json(route, created, 201)
  }
  const tokens = (state.tokens[id!] ??= [])
  if (method === 'GET') return json(route, { tokens })
  if (method === 'DELETE') {
    const found = tokens.find((t) => t.id === childId)
    if (found === undefined) return refuse(route, 404)
    found.state = 'revoked'

    return route.fulfill({ status: 204 })
  }
  if (!target.active) return refuse(route, 409, 'inactive_user')
  if (String(body?.['name']) === 'refuse-moi') return refuse(route, 400)
  const created = token(next('t'), String(body?.['name']), {
    expiresAt: String(body?.['expiresAt']),
    narrowing:
      body?.['permissions'] === undefined &&
      body?.['projects'] === undefined &&
      body?.['spaces'] === undefined
        ? null
        : {
            ...(body?.['permissions'] ? { permissions: body['permissions'] } : {}),
            ...(body?.['projects'] ? { projects: body['projects'] } : {}),
            ...(body?.['spaces'] ? { spaces: body['spaces'] } : {}),
          },
  })
  tokens.push(created)

  return json(route, { ...created, token: SECRET_TOKEN }, 201)
}
