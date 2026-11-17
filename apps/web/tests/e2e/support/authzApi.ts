import { PERMISSION_KEYS, scopesOf } from '@jalon/shared'
import type { Page, Request, Route } from '@playwright/test'

/** Identifiants fixes des données fictives, pour les retrouver dans les assertions. */
export const AUTHZ_IDS = {
  self: '00000000-0000-4000-8000-000000000001',
  sam: '00000000-0000-4000-8000-000000000002',
  lou: '00000000-0000-4000-8000-000000000003',
  team: '00000000-0000-4000-8000-0000000000a1',
  admins: '00000000-0000-4000-8000-0000000000a2',
  project: '00000000-0000-4000-8000-0000000000c1',
}

type MockRole = {
  id: string
  slug: string
  name: string
  scope: 'instance' | 'project' | 'space'
  isSystem: boolean
  keys: string[]
  grantCount: number
}

type MockGroup = { id: string; name: string; members: string[] }

type MockGrant = {
  id: string
  principalType: 'user' | 'group'
  principalId: string
  name: string
  email: string | null
  active: boolean
  memberCount: number | null
  role: string
  grantedAt: string
}

/** Ce que le faux serveur retient : les requêtes reçues et l'état modifiable. */
export type AuthzApiState = {
  roles: MockRole[]
  groups: MockGroup[]
  grants: MockGrant[]
  requests: Request[]
  /** Renvoie 403 à l'enregistrement d'un rôle quand vrai */
  forbidRoleSave: boolean
  /** Corps reçus par l'API, dans l'ordre, pour les assertions */
  bodies: { method: string; path: string; body: unknown }[]
}

const PEOPLE: Record<string, { name: string; email: string }> = {
  [AUTHZ_IDS.self]: { name: 'Ada Admin', email: 'ada.admin@example.com' },
  [AUTHZ_IDS.sam]: { name: 'Sam Durand', email: 'sam.durand@example.com' },
  [AUTHZ_IDS.lou]: { name: 'Lou Martin', email: 'lou.martin@example.com' },
}

const keysFor = (scope: 'instance' | 'project'): string[] =>
  PERMISSION_KEYS.filter((key: string) =>
    (scopesOf(key as never) as readonly string[]).includes(scope),
  )

const role = (
  slug: string,
  name: string,
  scope: 'instance' | 'project',
  over: Partial<MockRole>,
): MockRole => ({
  id: `role-${slug}`,
  slug,
  name,
  scope,
  isSystem: true,
  keys: [],
  grantCount: 0,
  ...over,
})

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const conflict = (route: Route, reason: string): Promise<void> =>
  json(route, { statusCode: 409, message: reason, reason }, 409)

const view = (state: AuthzApiState, role: MockRole): MockRole => ({
  ...role,
  grantCount:
    state.grants.filter((grant: MockGrant) => grant.role === role.id).length + role.grantCount,
})

/** Installe un faux serveur des accès : toutes les routes `/api` sont interceptées, aucune ne sort du navigateur. */
export const installAuthzApi = async (
  page: Page,
  over: Partial<AuthzApiState> = {},
): Promise<AuthzApiState> => {
  const state: AuthzApiState = {
    roles: [
      role('instance-admin', 'Instance admin', 'instance', { keys: keysFor('instance') }),
      role('project-creator', 'Project creator', 'instance', {
        keys: ['instance.projects.create'],
      }),
      role('project-viewer', 'Project viewer', 'project', { keys: ['project.read'] }),
      role('project-member', 'Project member', 'project', {
        keys: ['project.read', 'issue.create', 'issue.edit.own', 'page.edit'],
      }),
      role('project-lead', 'Project lead', 'project', { keys: ['project.read', 'issue.create'] }),
      role('project-admin', 'Project admin', 'project', { keys: keysFor('project') }),
      role('custom-support', 'Support', 'instance', {
        isSystem: false,
        keys: ['instance.audit.read'],
      }),
      role('custom-relecteur', 'Relecteur', 'project', {
        isSystem: false,
        keys: ['project.read', 'issue.create'],
        grantCount: 2,
      }),
    ],
    groups: [
      { id: AUTHZ_IDS.team, name: 'Equipe projet', members: [AUTHZ_IDS.sam] },
      { id: AUTHZ_IDS.admins, name: 'Administrateurs', members: [AUTHZ_IDS.self] },
    ],
    grants: [
      {
        id: 'grant-self',
        principalType: 'user',
        principalId: AUTHZ_IDS.self,
        name: 'Ada Admin',
        email: 'ada.admin@example.com',
        active: true,
        memberCount: null,
        role: 'role-instance-admin',
        grantedAt: '2026-03-03T09:00:00.000Z',
      },
      {
        id: 'grant-admins',
        principalType: 'group',
        principalId: AUTHZ_IDS.admins,
        name: 'Administrateurs',
        email: null,
        active: true,
        memberCount: 1,
        role: 'role-instance-admin',
        grantedAt: '2026-04-01T09:00:00.000Z',
      },
    ],
    requests: [],
    forbidRoleSave: false,
    bodies: [],
    ...over,
  }

  const roleById = (id: string): MockRole | undefined =>
    state.roles.find((candidate: MockRole) => candidate.id === id)
  const bindingRole = (id: string): unknown => {
    const found: MockRole = roleById(id) as MockRole

    return { id: found.id, slug: found.slug, name: found.name, isSystem: found.isSystem }
  }
  const groupRecord = (group: MockGroup): unknown => ({
    id: group.id,
    name: group.name,
    memberCount: group.members.length,
  })
  const bindingView = (grant: MockGrant): unknown => ({
    ...grant,
    role: bindingRole(grant.role),
    selfGranted: false,
  })

  await page.route(
    (url: URL) => url.pathname.startsWith('/api/'),
    async (route: Route) => {
      const request: Request = route.request()
      const url: URL = new URL(request.url())
      const path: string = url.pathname.replace('/api', '')
      const method: string = request.method()
      const body: unknown =
        request.postData() === null ? undefined : JSON.parse(request.postData() as string)
      state.requests.push(request)
      if (method !== 'GET') {
        state.bodies.push({ method, path, body })
      }
      const at = (pattern: RegExp): RegExpMatchArray | null => path.match(pattern)

      if (path === '/auth/me') {
        return json(route, {
          id: AUTHZ_IDS.self,
          email: 'ada.admin@example.com',
          displayName: 'Ada Admin',
          isInstanceAdmin: true,
          instancePermissions: keysFor('instance'),
          signInMethod: 'local',
        })
      }
      if (method === 'GET' && path === '/admin/roles') {
        return json(route, { roles: state.roles.map((r: MockRole) => view(state, r)) })
      }
      if (method === 'GET' && path === '/admin/permissions') {
        const areas = new Map<string, unknown[]>()
        for (const key of PERMISSION_KEYS) {
          const area: string = key.slice(0, key.indexOf('.'))
          areas.set(area, [...(areas.get(area) ?? []), { key, scopes: scopesOf(key) }])
        }

        return json(route, { areas: [...areas].map(([area, keys]) => ({ area, keys })) })
      }
      if (method === 'POST' && path === '/admin/roles') {
        const input = body as { name: string; scope?: 'instance' | 'project'; copyFrom?: string }
        const source: MockRole | undefined = input.copyFrom ? roleById(input.copyFrom) : undefined
        const created: MockRole = {
          id: `role-custom-${state.roles.length}`,
          slug: `custom-${state.roles.length}`,
          name: input.name,
          scope: source?.scope ?? input.scope ?? 'instance',
          isSystem: false,
          keys: [...(source?.keys ?? [])],
          grantCount: 0,
        }
        state.roles.push(created)

        return json(route, created, 201)
      }
      const roleMatch: RegExpMatchArray | null = at(/^\/admin\/roles\/([^/]+)$/)
      if (roleMatch && method === 'PATCH') {
        if (state.forbidRoleSave) {
          return json(route, { statusCode: 403, message: 'Forbidden' }, 403)
        }
        const target: MockRole = roleById(roleMatch[1] as string) as MockRole
        Object.assign(target, body)

        return json(route, view(state, target))
      }
      if (roleMatch && method === 'DELETE') {
        const target: MockRole = roleById(roleMatch[1] as string) as MockRole
        if (view(state, target).grantCount > 0) {
          return conflict(route, 'role_in_use')
        }
        state.roles = state.roles.filter((r: MockRole) => r.id !== target.id)

        return route.fulfill({ status: 204 })
      }
      if (method === 'GET' && path === '/admin/groups') {
        return json(route, { groups: state.groups.map(groupRecord) })
      }
      if (method === 'POST' && path === '/admin/groups') {
        const created: MockGroup = {
          id: `group-${state.groups.length}`,
          name: (body as { name: string }).name,
          members: [],
        }
        state.groups.push(created)

        return json(route, groupRecord(created), 201)
      }
      const groupMatch: RegExpMatchArray | null = at(/^\/admin\/groups\/([^/]+)$/)
      const group: MockGroup | undefined = state.groups.find(
        (g: MockGroup) =>
          g.id === (groupMatch?.[1] ?? at(/^\/admin\/groups\/([^/]+)\/members/)?.[1]),
      )
      if (groupMatch && method === 'GET' && group) {
        return json(route, {
          group: groupRecord(group),
          members: group.members.map((id: string) => ({
            id,
            displayName: PEOPLE[id]?.name,
            email: PEOPLE[id]?.email,
            status: 'active',
          })),
          grants: state.grants
            .filter((grant: MockGrant) => grant.principalId === group.id)
            .map((grant: MockGrant) => ({
              id: grant.id,
              role: bindingRole(grant.role),
              scope: 'instance',
              project: null,
              grantedAt: grant.grantedAt,
            })),
        })
      }
      if (group && method === 'POST' && at(/\/members$/)) {
        const userId: string = (body as { userId: string }).userId
        if (group.members.includes(userId)) {
          return conflict(route, 'already_member')
        }
        group.members.push(userId)

        return json(
          route,
          {
            id: userId,
            displayName: PEOPLE[userId]?.name,
            email: PEOPLE[userId]?.email,
            status: 'active',
          },
          201,
        )
      }
      const memberMatch: RegExpMatchArray | null = at(
        /^\/admin\/groups\/([^/]+)\/members\/([^/]+)$/,
      )
      if (group && memberMatch && method === 'DELETE') {
        if (group.id === AUTHZ_IDS.admins) {
          return conflict(route, 'last_admin')
        }
        group.members = group.members.filter((id: string) => id !== memberMatch[2])

        return route.fulfill({ status: 204 })
      }
      if (method === 'GET' && path === '/admin/grants') {
        return json(route, { grants: state.grants.map(bindingView) })
      }
      if (method === 'POST' && path === '/admin/grants') {
        const input = body as { principalType: 'user' | 'group'; principalId: string; role: string }
        const group: MockGroup | undefined = state.groups.find(
          (g: MockGroup) => g.id === input.principalId,
        )
        const created: MockGrant = {
          id: `grant-${state.grants.length}`,
          principalType: input.principalType,
          principalId: input.principalId,
          name: group?.name ?? PEOPLE[input.principalId]?.name ?? '',
          email: group ? null : (PEOPLE[input.principalId]?.email ?? null),
          active: true,
          memberCount: group ? group.members.length : null,
          role: input.role,
          grantedAt: new Date().toISOString(),
        }
        state.grants.push(created)

        return json(route, bindingView(created), 201)
      }
      const grantMatch: RegExpMatchArray | null = at(/^\/admin\/grants\/([^/]+)$/)
      if (grantMatch && method === 'DELETE') {
        state.grants = state.grants.filter((grant: MockGrant) => grant.id !== grantMatch[1])

        return route.fulfill({ status: 204 })
      }
      if (method === 'GET' && path === '/admin/projects') {
        return json(route, {
          projects: [
            {
              id: AUTHZ_IDS.project,
              key: 'ALPHA',
              name: 'Projet Alpha',
              lead: { id: AUTHZ_IDS.sam, displayName: 'Sam Durand' },
              memberCount: 4,
              archived: false,
            },
            {
              id: 'project-2',
              key: 'OLDIE',
              name: 'Ancien projet',
              lead: null,
              memberCount: 1,
              archived: true,
            },
          ],
        })
      }
      if (method === 'POST' && at(/^\/admin\/projects\/[^/]+\/self-grant$/)) {
        const target: MockRole = roleById(`role-${(body as { role: string }).role}`) as MockRole

        return json(
          route,
          {
            ...(bindingView({ ...state.grants[0], id: 'self' } as MockGrant) as object),
            role: bindingRole(target.id),
            selfGranted: true,
          },
          201,
        )
      }
      if (method === 'GET' && path === '/directory/users') {
        const q: string = (url.searchParams.get('q') ?? '').toLowerCase()

        return json(route, {
          users: Object.entries(PEOPLE)
            .filter(([, person]) => person.name.toLowerCase().includes(q))
            .map(([id, person]) => ({ id, displayName: person.name, email: person.email })),
        })
      }
      if (method === 'GET' && path === '/directory/groups') {
        const q: string = (url.searchParams.get('q') ?? '').toLowerCase()

        return json(route, {
          groups: state.groups
            .filter((g: MockGroup) => g.name.toLowerCase().includes(q))
            .map(groupRecord),
        })
      }

      return json(route, {}, 404)
    },
  )

  return state
}
