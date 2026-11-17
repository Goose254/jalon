import type { Page, Request, Route } from '@playwright/test'

import {
  member,
  ME_ID,
  PROJECT_IDS,
  project,
  ROLES,
  type MockMember,
  type MockProject,
} from '@tests/e2e/support/projectsData'
import { PEOPLE } from '@tests/e2e/support/ticketsData'

export { PROJECT_IDS }

/** Ce que le faux serveur retient : l'état modifiable, les corps reçus et les réglages de scénario. */
export type ProjectsApiState = {
  instancePermissions: string[]
  projects: MockProject[]
  members: Record<string, MockMember[]>
  /** Corps JSON reçus, par `MÉTHODE /chemin` */
  sent: Record<string, unknown[]>
  /** Rôles que l'appelant ne peut pas accorder */
  ungrantable: string[]
  /** Personnes qui lisent le projet sans y être membres directs (accès par un groupe), par projet */
  groupPeople: Record<string, { id: string; displayName: string }[]>
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const conflict = (route: Route, reason: string): Promise<void> =>
  json(route, { statusCode: 409, message: 'Conflict', reason }, 409)

/** Installe un faux serveur de projets : toutes les routes `/api` sont interceptées, aucune ne sort du navigateur. */
export const installProjectsApi = async (
  page: Page,
  over: Partial<ProjectsApiState> = {},
): Promise<ProjectsApiState> => {
  const state: ProjectsApiState = {
    instancePermissions: ['instance.projects.create'],
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        category: 'Interne',
        description: 'Reprise du portail des équipes.',
      }),
      project(PROJECT_IDS.beta, 'BET', 'Application mobile', {
        category: 'Produit',
        lead: null,
        permissions: ['project.read', 'issue.create'],
      }),
      project(PROJECT_IDS.gamma, 'GAM', 'Migration des archives', {
        archivedAt: '2026-09-01T09:00:00.000Z',
        permissions: ['project.read'],
      }),
    ],
    members: {
      [PROJECT_IDS.alpha]: [
        member('1', 'Ada Admin', ROLES[3]!),
        member('2', 'Sam Durand', ROLES[1]!),
        member('3', 'Lou Ancien', ROLES[0]!, { active: false }),
        member('4', 'Équipe design', ROLES[1]!, {
          principalType: 'group',
          email: null,
          memberCount: 4,
        }),
        member('5', 'Noa Support', ROLES[3]!, { selfGranted: true }),
      ],
      [PROJECT_IDS.beta]: [member('6', 'Ada Admin', ROLES[1]!)],
      [PROJECT_IDS.gamma]: [member('7', 'Ada Admin', ROLES[0]!)],
    },
    sent: {},
    ungrantable: [],
    groupPeople: { [PROJECT_IDS.alpha]: [PEOPLE.lea] },
    ...over,
  }
  let counter = 100

  await page.route(
    (url: URL) => url.pathname.startsWith('/api/'),
    async (route: Route) => {
      const request: Request = route.request()
      const url: URL = new URL(request.url())
      const path: string = url.pathname.replace('/api', '')
      const method: string = request.method()
      const raw: string | null = request.postData()
      const body = raw === null ? null : (JSON.parse(raw) as Record<string, unknown>)
      if (body !== null) {
        ;(state.sent[`${method} ${path}`] ??= []).push(body)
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
      if (path === '/directory/users') {
        const q: string = (url.searchParams.get('q') ?? '').toLowerCase()
        const users = [
          {
            id: '30000000-0000-4000-8000-000000000001',
            displayName: 'Camille Laurent',
            email: 'camille.laurent@example.com',
          },
          {
            id: '30000000-0000-4000-8000-000000000002',
            displayName: 'Julien Moreau',
            email: 'julien.moreau@example.com',
          },
        ].filter((u) => u.displayName.toLowerCase().includes(q) || u.email.includes(q))

        return json(route, { users })
      }
      if (path === '/directory/groups') {
        const q: string = (url.searchParams.get('q') ?? '').toLowerCase()
        const groups = [
          { id: '40000000-0000-4000-8000-000000000001', name: 'Équipe support', memberCount: 6 },
        ].filter((g) => g.name.toLowerCase().includes(q))

        return json(route, { groups })
      }
      if (method === 'GET' && path === '/projects') {
        const archived: string = url.searchParams.get('archived') ?? 'false'
        const projects = state.projects.filter(
          (p) => archived === 'all' || (archived === 'true') === (p.archivedAt !== null),
        )

        return json(route, { projects })
      }
      if (method === 'POST' && path === '/projects') {
        const input = body as { key: string; name: string; leadId?: string }
        if (state.projects.some((p) => p.key === input.key)) {
          return conflict(route, 'key_taken')
        }
        counter += 1
        const created = project(
          `10000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
          input.key,
          input.name,
          {
            description: String(body?.['description'] ?? ''),
            category: (body?.['category'] as string | undefined) ?? null,
          },
        )
        state.projects.push(created)
        state.members[created.id] = [member('90', 'Ada Admin', ROLES[3]!)]

        return json(route, created, 201)
      }

      const match =
        /^\/projects\/([^/]+)(?:\/(members|roles|archive|restore|people)(?:\/([^/]+))?)?$/.exec(
          path,
        )
      const current = match ? state.projects.find((p) => p.id === match[1]) : undefined
      if (!match || !current) {
        return json(route, { statusCode: 404, message: 'Not Found' }, 404)
      }
      const [, , section, bindingId] = match
      const members: MockMember[] = (state.members[current.id] ??= [])

      if (section === undefined) {
        if (method === 'PATCH') {
          Object.assign(current, body, {
            lead:
              body && 'leadId' in body
                ? body['leadId'] === null
                  ? null
                  : { id: String(body['leadId']), displayName: 'Camille Laurent' }
                : current.lead,
          })
          delete (current as Record<string, unknown>)['leadId']
        }

        return json(route, current)
      }
      if (section === 'archive' || section === 'restore') {
        current.archivedAt = section === 'archive' ? '2026-11-16T09:00:00.000Z' : null

        return json(route, current)
      }
      if (section === 'roles') {
        return json(route, {
          roles: ROLES.map((role) => ({
            ...role,
            keys: [],
            grantable: !state.ungrantable.includes(role.slug),
          })),
        })
      }
      if (section === 'people') {
        // Comme l'API : un texte vide est refusé, la liste est triée par nom et limitée à cinquante.
        const text: string | null = url.searchParams.get('q')
        if (text !== null && text.trim() === '') {
          return json(route, { statusCode: 400, message: 'Requête invalide.' }, 400)
        }
        const needle: string = (text ?? '').toLowerCase()
        const direct = members
          .filter((m) => m.principalType === 'user' && m.active)
          .map((m) => ({ id: m.principalId, displayName: m.name }))
        const people = [...direct, ...(state.groupPeople[current.id] ?? [])]
          .filter((person) => person.displayName.toLowerCase().includes(needle))
          .sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'))
          .slice(0, 50)

        return json(route, { people })
      }
      if (method === 'GET') {
        return json(route, { members })
      }
      if (method === 'POST') {
        const input = body as { principalType: 'user' | 'group'; principalId: string; role: string }
        if (members.some((m) => m.principalId === input.principalId)) {
          return conflict(route, 'already_member')
        }
        counter += 1
        const role = ROLES.find((r) => r.id === input.role) ?? ROLES[1]!
        const added = member(
          String(counter),
          input.principalType === 'group' ? 'Équipe support' : 'Camille Laurent',
          role,
          {
            principalId: input.principalId,
            principalType: input.principalType,
            memberCount: input.principalType === 'group' ? 6 : null,
            email: input.principalType === 'group' ? null : 'camille.laurent@example.com',
          },
        )
        members.push(added)

        return json(route, added, 201)
      }
      const target = members.find((m) => m.id === bindingId)
      if (!target) {
        return json(route, { statusCode: 404, message: 'Not Found' }, 404)
      }
      const admins = members.filter((m) => m.role.slug === 'project-admin' && m.active)
      const lastAdmin = target.role.slug === 'project-admin' && admins.length === 1
      if (method === 'PATCH') {
        const role = ROLES.find((r) => r.id === (body as { role: string }).role)
        if (lastAdmin && role?.slug !== 'project-admin') {
          return conflict(route, 'last_admin')
        }
        if (role) {
          target.role = role
        }

        return json(route, target)
      }
      if (lastAdmin) {
        return conflict(route, 'last_admin')
      }
      state.members[current.id] = members.filter((m) => m.id !== bindingId)

      return route.fulfill({ status: 204 })
    },
  )

  return state
}
