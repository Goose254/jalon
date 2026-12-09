import type { Page, Request, Route } from '@playwright/test'

import {
  ADA,
  PAGE_IDS,
  SAM,
  SEED_PAGES,
  SEED_SPACES,
  SPACE_IDS,
  doc,
  type MockComment,
  type MockPage,
  type MockSpace,
  type MockVersion,
} from '@tests/e2e/support/spacesData'

/** Ce que le faux serveur des documents retient : l'état modifiable, les corps reçus et les réglages de scénario. */
export type SpacesApiState = {
  instancePermissions: string[]
  spaces: MockSpace[]
  pages: MockPage[]
  versions: Record<string, MockVersion[]>
  comments: Record<string, MockComment[]>
  attachments: Record<string, unknown[]>
  restrictions: Record<string, { view: string[] | null; edit: string[] | null }>
  members: Record<string, unknown[]>
  sent: Record<string, unknown[]>
  /** Statut à renvoyer, une fois, pour `MÉTHODE /chemin` */
  fail: Record<string, { status: number; reason?: string; times?: number }>
  /** Pages que l'appelant ne lit pas : leur lecture répond 404 */
  hidden: string[]
  pageNotifications: unknown[]
  searchHits: unknown[]
  orphans: unknown[]
  /** Pages que la résolution des références ne rend pas */
  unresolvable: string[]
  /** Liens explicites par page de départ */
  relations: Record<string, { id: string; note: string; createdAt: string; target: object }[]>
  /** Identifiants des pages en favori */
  favourites: string[]
}

const json = (route: Route, body: unknown, status: number = 200): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const conflict = (route: Route, reason: string, extra: object = {}): Promise<void> =>
  json(route, { statusCode: 409, message: 'Conflict', reason, ...extra }, 409)

const NOT_FOUND = { statusCode: 404, message: 'Not Found' }

const ROLES = [
  { id: 'r-viewer', slug: 'space-viewer', name: 'Viewer', isSystem: true },
  { id: 'r-member', slug: 'space-member', name: 'Member', isSystem: true },
  { id: 'r-admin', slug: 'space-admin', name: 'Admin', isSystem: true },
]

const member = (
  id: string,
  name: string,
  role: (typeof ROLES)[number],
  over: object = {},
): object => ({
  id,
  principalType: 'user',
  principalId: `70000000-0000-4000-8000-0000000000${id.padStart(2, '0')}`,
  name,
  email: `${name.split(' ')[0]?.toLowerCase()}@example.com`,
  active: true,
  memberCount: null,
  role,
  selfGranted: false,
  grantedAt: '2026-10-01T09:00:00.000Z',
  ...over,
})

const view = (state: SpacesApiState, current: MockPage): object => {
  const space = state.spaces.find((s) => s.id === current.spaceId)!
  const chain: MockPage[] = []
  for (
    let parent = state.pages.find((p) => p.id === current.parentId);
    parent !== undefined;
    parent = state.pages.find((p) => p.id === parent?.parentId)
  ) {
    chain.unshift(parent)
  }

  return {
    ...current,
    spaceKey: space.key,
    author: ADA,
    createdAt: '2026-10-02T09:00:00.000Z',
    updatedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    kind: current.kind ?? 'page',
    icon: current.icon ?? null,
    iconColor: current.iconColor ?? null,
    ancestors: chain.map((p) => ({
      id: p.id,
      title: p.title,
      kind: p.kind ?? 'page',
      icon: p.icon ?? null,
      iconColor: p.iconColor ?? null,
    })),
  }
}

/** Une page sans texte, que le faux serveur laisse devenir un dossier. */
const isEmpty = (p: MockPage): boolean => !JSON.stringify(p.content).includes('"text"')

/** Le contenu d'un dossier (ou la racine de l'espace) en liste, comme la route du même nom. */
const listing = (
  state: SpacesApiState,
  spaceId: string,
  parentId: string | null,
  query: URLSearchParams = new URLSearchParams(),
): object => ({
  items: state.pages
    .filter((p) => p.spaceId === spaceId && p.parentId === parentId && p.archivedAt === null)
    .filter((p) => !state.hidden.includes(p.id))
    .sort((a, b) => {
      const way = query.get('order') === 'desc' ? -1 : 1

      return query.get('sort') === 'title'
        ? way * a.title.localeCompare(b.title, 'fr')
        : way * a.rank.localeCompare(b.rank)
    })
    .map((p) => ({
      ...node(p),
      hasChildren: state.pages.some((c) => c.parentId === p.id),
      updatedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      lastEditor: p.lastEditor,
    })),
  truncated: false,
})

const node = (p: MockPage): object => ({
  id: p.id,
  parentId: p.parentId,
  title: p.title,
  kind: p.kind ?? 'page',
  icon: p.icon ?? null,
  iconColor: p.iconColor ?? null,
  rank: p.rank,
  viewRestricted: p.viewRestricted,
  editRestricted: p.editRestricted,
})

/**
 * Installe un faux serveur des documents. Il répond aux routes des espaces, des pages, de l'historique, des
 * commentaires, des pièces jointes, des références, de la recherche, des mentions de page et de l'administration
 * des espaces ; le reste est passé au serveur simulé suivant (projets, par exemple). La co-édition est simulée par
 * `__JALON_FAKE_COLLAB__` : aucune WebSocket.
 */
export const installSpacesApi = async (
  page: Page,
  over: Partial<SpacesApiState> = {},
): Promise<SpacesApiState> => {
  const state: SpacesApiState = {
    instancePermissions: ['instance.spaces.create'],
    spaces: SEED_SPACES(),
    pages: SEED_PAGES(),
    versions: {
      [PAGE_IDS.home]: [
        {
          id: '80000000-0000-4000-8000-000000000002',
          sequence: 2,
          label: 'Relue',
          origin: 'manual',
          author: ADA,
          contributors: [ADA, SAM],
          createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
          content: doc('Version relue'),
        },
        {
          id: '80000000-0000-4000-8000-000000000001',
          sequence: 1,
          label: null,
          origin: 'idle',
          author: SAM,
          contributors: [SAM],
          createdAt: new Date(Date.now() - 26 * 3_600_000).toISOString(),
          content: doc('Première version'),
        },
      ],
    },
    comments: {
      [PAGE_IDS.home]: [
        {
          id: '90000000-0000-4000-8000-000000000001',
          author: SAM,
          body: doc('Un point à vérifier'),
          createdAt: new Date(Date.now() - 3_600_000).toISOString(),
          editedAt: null,
          resolved: false,
          resolvedAt: null,
          resolvedBy: null,
        },
        {
          id: '90000000-0000-4000-8000-000000000002',
          author: ADA,
          body: doc('Point traité'),
          createdAt: new Date(Date.now() - 7_200_000).toISOString(),
          editedAt: null,
          resolved: true,
          resolvedAt: new Date(Date.now() - 3_000_000).toISOString(),
          resolvedBy: SAM,
        },
      ],
    },
    attachments: {
      [PAGE_IDS.home]: [
        {
          id: 'a0000000-0000-4000-8000-000000000001',
          fileName: 'schema.png',
          contentType: 'image/png',
          size: 2048,
          sha256: 'x',
          uploader: ADA,
          createdAt: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
    },
    restrictions: {},
    members: {
      [SPACE_IDS.wiki]: [
        member('1', 'Ada Admin', ROLES[2]!),
        member('2', 'Sam Durand', ROLES[1]!),
        member('3', 'Lou Ancien', ROLES[0]!, { active: false }),
        member('4', 'Équipe design', ROLES[1]!, {
          principalType: 'group',
          email: null,
          memberCount: 4,
        }),
      ],
    },
    sent: {},
    fail: {},
    hidden: [],
    pageNotifications: [],
    searchHits: [],
    orphans: [],
    unresolvable: [],
    relations: {},
    favourites: [],
    ...over,
  }
  let counter = 200

  await page.addInitScript((): void => {
    ;(window as unknown as { __JALON_FAKE_COLLAB__: object }).__JALON_FAKE_COLLAB__ = {}
  })

  await page.route(
    (url: URL) =>
      /^\/api\/(auth\/me|spaces|pages|page-favourites|references|search|page-notifications|notifications|admin\/spaces|admin\/page-orphans|directory)/.test(
        url.pathname,
      ),
    async (route: Route) => {
      const request: Request = route.request()
      const url: URL = new URL(request.url())
      const path: string = url.pathname.replace('/api', '')
      const method: string = request.method()
      const raw: string | null = request.postData()
      const body =
        raw === null || raw.startsWith('--') ? null : (JSON.parse(raw) as Record<string, unknown>)
      const key = `${method} ${path}`
      if (body !== null) {
        ;(state.sent[key] ??= []).push(body)
      }
      const planned = state.fail[key]
      if (planned !== undefined) {
        planned.times = (planned.times ?? 1) - 1
        if (planned.times <= 0) {
          delete state.fail[key]
        }

        return planned.reason === undefined
          ? json(route, { statusCode: planned.status, message: 'Erreur' }, planned.status)
          : conflict(route, planned.reason)
      }

      if (path === '/auth/me') {
        return json(route, {
          id: ADA.id,
          email: 'ada.admin@example.com',
          displayName: ADA.displayName,
          isInstanceAdmin: false,
          signInMethod: 'local',
          instancePermissions: state.instancePermissions,
        })
      }
      if (path.startsWith('/notifications')) {
        if (path === '/notifications/unread-count') {
          return json(route, { count: 0 })
        }

        return json(route, { notifications: [], nextCursor: null, unreadCount: 0 })
      }
      if (/^\/pages\/[^/]+\/export\.md$/.test(path)) {
        return route.fulfill({
          status: 200,
          contentType: 'text/markdown; charset=utf-8',
          body: '# Accueil\n',
        })
      }
      if (path === '/page-notifications') {
        const unread = (state.pageNotifications as { read: boolean }[]).filter(
          (n) => !n.read,
        ).length

        return json(route, {
          notifications: state.pageNotifications,
          nextCursor: null,
          unreadCount: unread,
        })
      }
      if (path === '/page-notifications/read-all') {
        for (const n of state.pageNotifications as { read: boolean }[]) {
          n.read = true
        }

        return json(route, { marked: 1 })
      }
      if (/^\/page-notifications\/[^/]+\/read$/.test(path)) {
        const id = path.split('/')[2]
        const found = (state.pageNotifications as { id: string; read: boolean }[]).find(
          (n) => n.id === id,
        )
        if (found !== undefined) {
          found.read = true
        }

        return route.fulfill({ status: 204 })
      }
      if (path === '/search') {
        return json(route, { results: state.searchHits })
      }
      if (path === '/references/resolve') {
        const ids = (body?.['ids'] as string[] | undefined) ?? []
        const resolved = ids
          .map((id) => state.pages.find((p) => p.id === id))
          .filter((p): p is MockPage => p !== undefined && !state.unresolvable.includes(p.id))
          .map((p) => ({
            kind: 'page',
            id: p.id,
            title: p.title,
            pageKind: p.kind ?? 'page',
            icon: p.icon ?? null,
            iconColor: p.iconColor ?? null,
            spaceId: p.spaceId,
            spaceKey: state.spaces.find((s) => s.id === p.spaceId)!.key,
          }))

        return json(route, { resolved })
      }
      if (path === '/page-favourites') {
        const items = state.favourites
          .map((id) => state.pages.find((p) => p.id === id))
          .filter((p): p is MockPage => p !== undefined && !state.hidden.includes(p.id))
          .map((p) => ({
            kind: 'page',
            id: p.id,
            title: p.title,
            pageKind: p.kind ?? 'page',
            icon: p.icon ?? null,
            iconColor: p.iconColor ?? null,
            spaceId: p.spaceId,
            spaceKey: state.spaces.find((s) => s.id === p.spaceId)!.key,
          }))

        return json(route, { items })
      }
      if (path === '/admin/spaces') {
        return json(route, {
          spaces: state.spaces.map((s) => ({
            id: s.id,
            key: s.key,
            name: s.name,
            projectId: s.projectId,
            memberCount: 3,
            pageCount: state.pages.filter((p) => p.spaceId === s.id).length,
            archived: s.archivedAt !== null,
          })),
        })
      }
      if (/^\/admin\/spaces\/[^/]+\/self-grant$/.test(path)) {
        return json(route, member('9', 'Ada Admin', ROLES[0]!, { selfGranted: true }), 201)
      }
      if (path === '/admin/page-orphans') {
        return json(route, { pages: state.orphans })
      }
      if (/^\/admin\/page-orphans\/[^/]+\/unrestrict$/.test(path)) {
        const id = path.split('/')[3]
        state.orphans = (state.orphans as { pageId: string }[]).filter((o) => o.pageId !== id)

        return route.fulfill({ status: 204 })
      }
      if (path === '/directory/users') {
        return json(route, { users: [] })
      }
      if (path === '/directory/groups') {
        return json(route, { groups: [] })
      }

      // -- Espaces --
      if (method === 'GET' && path === '/spaces') {
        const archived: string = url.searchParams.get('archived') ?? 'false'

        return json(route, {
          spaces: state.spaces.filter(
            (s) => archived === 'all' || (archived === 'true') === (s.archivedAt !== null),
          ),
        })
      }
      if (method === 'POST' && path === '/spaces') {
        const input = body as { key: string; name: string; description?: string }
        if (state.spaces.some((s) => s.key === input.key)) {
          return conflict(route, 'key_taken')
        }
        counter += 1
        const created: MockSpace = {
          id: `50000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
          key: input.key,
          name: input.name,
          description: input.description ?? '',
          projectId: null,
          archivedAt: null,
          createdAt: new Date().toISOString(),
          permissions: [
            'page.read',
            'page.create',
            'page.edit',
            'page.delete',
            'space.settings.manage',
            'space.members.manage',
            'page.restrict',
            'page.comment',
            'page.comment.moderate',
          ],
        }
        state.spaces.push(created)
        state.members[created.id] = [member('1', 'Ada Admin', ROLES[2]!)]

        return json(route, created, 201)
      }
      const spaceMatch = /^\/spaces\/([^/]+)(?:\/(.+))?$/.exec(path)
      if (spaceMatch !== null) {
        const current = state.spaces.find((s) => s.id === spaceMatch[1])
        if (current === undefined) {
          return json(route, NOT_FOUND, 404)
        }
        const section = spaceMatch[2]
        if (section === undefined) {
          if (method === 'PATCH') {
            Object.assign(current, body)
          }

          return json(route, current)
        }
        if (section === 'archive' || section === 'restore') {
          current.archivedAt = section === 'archive' ? '2026-11-16T09:00:00.000Z' : null

          return json(route, current)
        }
        if (section === 'roles') {
          return json(route, {
            roles: ROLES.map((role) => ({ ...role, keys: [], grantable: true })),
          })
        }
        if (section.startsWith('members')) {
          const list = (state.members[current.id] ??= []) as {
            id: string
            role: { slug: string }
          }[]
          const bindingId = section.split('/')[1]
          if (method === 'GET') {
            return json(route, { members: list })
          }
          if (method === 'POST') {
            counter += 1
            const added = member(String(counter), 'Camille Laurent', ROLES[1]!) as {
              id: string
              role: { slug: string }
            }
            list.push(added)

            return json(route, added, 201)
          }
          const target = list.find((m) => m.id === bindingId)
          if (target === undefined) {
            return json(route, NOT_FOUND, 404)
          }
          const admins = list.filter((m) => m.role.slug === 'space-admin')
          const lastAdmin = target.role.slug === 'space-admin' && admins.length === 1
          if (method === 'PATCH') {
            const role = ROLES.find((r) => r.id === (body as { role: string }).role)
            if (lastAdmin && role?.slug !== 'space-admin') {
              return conflict(route, 'last_admin')
            }
            if (role !== undefined) {
              target.role = role
            }

            return json(route, target)
          }
          if (lastAdmin) {
            return conflict(route, 'last_admin')
          }
          state.members[current.id] = list.filter((m) => m.id !== bindingId)

          return route.fulfill({ status: 204 })
        }
        const inSpace = state.pages.filter((p) => p.spaceId === current.id)
        if (section === 'pages' && method === 'GET') {
          return json(route, {
            pages: inSpace.filter((p) => p.archivedAt === null).map(node),
            truncated: false,
          })
        }
        if (section === 'root-pages') {
          return json(route, {
            pages: inSpace
              .filter((p) => p.archivedAt === null && p.parentId === null)
              .map((p) => ({ ...node(p), hasChildren: inSpace.some((c) => c.parentId === p.id) })),
          })
        }
        if (section === 'listing') {
          return json(
            route,
            listing(state, current.id, null, new URL(route.request().url()).searchParams),
          )
        }
        if (section === 'pages/archived') {
          return json(route, {
            pages: inSpace
              .filter((p) => p.archivedAt !== null)
              .map((p) => ({
                id: p.id,
                title: p.title,
                parentId: p.parentId,
                archivedAt: p.archivedAt,
              })),
          })
        }
        if (section === 'pages' && method === 'POST') {
          counter += 1
          const input = body as {
            title: string
            parentId?: string | null
            kind?: 'page' | 'folder'
            icon?: string | null
            markdown?: string
          }
          const created: MockPage = {
            ...SEED_PAGES()[0]!,
            id: `60000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
            spaceId: current.id,
            parentId: input.parentId ?? null,
            title: input.title,
            rank: `z${String(counter).padStart(4, '0')}`,
            kind: input.kind ?? 'page',
            icon: input.icon ?? null,
            // Un fichier importé : le texte devient le contenu, sans conversion.
            ...(input.markdown === undefined ? {} : { content: doc(input.markdown) }),
          }
          state.pages.push(created)

          return json(route, view(state, created), 201)
        }
      }

      // -- Pages --
      const pageMatch = /^\/pages\/([^/]+)(?:\/(.+))?$/.exec(path)
      if (pageMatch !== null) {
        const current = state.pages.find((p) => p.id === pageMatch[1])
        const section = pageMatch[2]
        if (current === undefined || state.hidden.includes(current.id)) {
          return json(route, NOT_FOUND, 404)
        }
        const space = state.spaces.find((s) => s.id === current.spaceId)!
        if (section === undefined) {
          if (method === 'PATCH') {
            const patch = body as {
              title?: string
              kind?: 'page' | 'folder'
              icon?: string | null
              iconColor?: string | null
            }
            if (patch.kind === 'folder' && !isEmpty(current)) {
              return conflict(route, 'page_not_empty')
            }
            current.title = patch.title ?? current.title
            current.kind = patch.kind ?? current.kind
            if (patch.icon !== undefined) {
              current.icon = patch.icon
            }
            if (patch.iconColor !== undefined) {
              current.iconColor = patch.iconColor
            }
          }

          return json(route, view(state, current))
        }
        if (section === 'listing') {
          return json(
            route,
            listing(state, space.id, current.id, new URL(route.request().url()).searchParams),
          )
        }
        if (section === 'favourite') {
          state.favourites = state.favourites.filter((id) => id !== current.id)
          if (method === 'PUT') {
            state.favourites.unshift(current.id)
          }

          return route.fulfill({ status: 204 })
        }
        if (section === 'relations' || section.startsWith('relations/')) {
          const list = (state.relations[current.id] ??= [])
          if (method === 'GET') {
            return json(route, { items: list })
          }
          if (method === 'POST') {
            const input = body as {
              target: { kind: string; id?: string; key?: string }
              note?: string
            }
            const other = state.pages.find((p) => p.id === input.target.id)
            if (other === undefined || state.hidden.includes(other.id)) {
              return json(route, NOT_FOUND, 404)
            }
            if (list.some((relation) => (relation.target as { id: string }).id === other.id)) {
              return conflict(route, 'relation_exists')
            }
            counter += 1
            const created = {
              id: `b0000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
              note: input.note ?? '',
              createdAt: new Date().toISOString(),
              target: {
                kind: 'page',
                id: other.id,
                title: other.title,
                pageKind: other.kind ?? 'page',
                icon: other.icon ?? null,
                iconColor: other.iconColor ?? null,
                spaceId: other.spaceId,
                spaceKey: state.spaces.find((s) => s.id === other.spaceId)!.key,
              },
            }
            list.push(created)

            return json(route, created, 201)
          }
          const relationId = section.split('/')[1]
          state.relations[current.id] = list.filter((relation) => relation.id !== relationId)

          return route.fulfill({ status: 204 })
        }
        if (section === 'children') {
          return json(route, {
            pages: state.pages
              .filter((p) => p.parentId === current.id && p.archivedAt === null)
              .map((p) => ({
                ...node(p),
                hasChildren: state.pages.some((c) => c.parentId === p.id),
              })),
          })
        }
        if (section === 'duplicate') {
          counter += 1
          const copy: MockPage = {
            ...current,
            id: `60000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
            title: `Copie de ${current.title}`,
            rank: `${current.rank}m`,
          }
          state.pages.push(copy)

          return json(route, view(state, copy), 201)
        }
        if (section === 'move') {
          const input = body as {
            parentId: string | null
            spaceId?: string
            releaseInherited?: boolean
          }
          if (input.spaceId !== undefined) {
            const below = (id: string): MockPage[] =>
              state.pages.filter((p) => p.parentId === id).flatMap((p) => [p, ...below(p.id)])
            for (const moved of [current, ...below(current.id)]) {
              moved.spaceId = input.spaceId
            }
          }
          if (
            current.parentId === PAGE_IDS.home &&
            input.parentId === null &&
            input.releaseInherited !== true &&
            current.viewRestricted
          ) {
            return conflict(route, 'page_restriction_lost', { kinds: ['view'] })
          }
          current.parentId = input.parentId

          return json(route, view(state, current))
        }
        if (section === 'archive') {
          const hasChildren = state.pages.some(
            (p) => p.parentId === current.id && p.archivedAt === null,
          )
          if (hasChildren && (body as { withChildren?: boolean }).withChildren !== true) {
            return conflict(route, 'page_has_children')
          }
          const below = (id: string): string[] =>
            state.pages
              .filter((p) => p.parentId === id && p.archivedAt === null)
              .flatMap((p) => [p.id, ...below(p.id)])
          if (below(current.id).some((id) => state.hidden.includes(id))) {
            return conflict(route, 'page_subtree_protected')
          }
          current.archivedAt = '2026-11-18T09:00:00.000Z'

          return json(route, { archivedCount: 1 })
        }
        if (section === 'restore') {
          current.archivedAt = null

          return json(route, view(state, current))
        }
        if (section === 'restrictions' || section.startsWith('restrictions/')) {
          const stored = (state.restrictions[current.id] ??= { view: null, edit: null })
          const kind = section.split('/')[1] as 'view' | 'edit' | undefined
          if (kind !== undefined && method === 'PUT') {
            const principals = (body as { principals: { type: string; id: string }[] }).principals
            if (principals.some((p) => p.id === 'lockout')) {
              return conflict(route, 'restriction_lockout')
            }
            stored[kind] = principals.map((p) => p.id)
            current[kind === 'view' ? 'viewRestricted' : 'editRestricted'] = true

            return route.fulfill({ status: 204 })
          }
          if (kind !== undefined && method === 'DELETE') {
            stored[kind] = null
            current[kind === 'view' ? 'viewRestricted' : 'editRestricted'] = false

            return route.fulfill({ status: 204 })
          }
          const own = (ids: string[] | null): unknown =>
            ids === null
              ? null
              : ids.map((id, index) => ({
                  type: id.startsWith('g') ? 'group' : 'user',
                  id,
                  name:
                    id === ADA.id
                      ? 'Ada Admin'
                      : id.startsWith('g')
                        ? 'Équipe design'
                        : `Personne ${index + 1}`,
                  active: id !== 'inactive',
                }))
          const parent = state.pages.find((p) => p.id === current.parentId)

          return json(route, {
            view: {
              own: own(
                stored.view ?? (current.viewRestricted && parent === undefined ? [ADA.id] : null),
              ),
              inheritedFrom: parent?.viewRestricted ? [{ id: parent.id, title: parent.title }] : [],
            },
            edit: { own: own(stored.edit), inheritedFrom: [] },
          })
        }
        if (section.startsWith('versions')) {
          const list = (state.versions[current.id] ??= [])
          const versionId = section.split('/')[1]
          const strip = ({ content: _content, ...summary }: MockVersion): object => summary
          if (versionId === undefined) {
            if (method === 'POST') {
              counter += 1
              const label = (body as { label?: string } | null)?.label ?? null
              const created: MockVersion = {
                id: `80000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
                sequence: (list[0]?.sequence ?? 0) + 1,
                label,
                origin: 'manual',
                author: ADA,
                contributors: [ADA],
                createdAt: new Date().toISOString(),
                content: current.content,
              }
              list.unshift(created)

              return json(route, { version: strip(created), created: true }, 201)
            }

            return json(route, { versions: list.map(strip), nextCursor: null })
          }
          if (section.endsWith('/restore')) {
            const found = list.find((v) => v.id === versionId)
            if (found !== undefined) {
              current.content = found.content
            }

            return json(route, view(state, current))
          }
          const found = list.find((v) => v.id === versionId)
          if (found === undefined) {
            return json(route, NOT_FOUND, 404)
          }
          if (method === 'PATCH') {
            found.label = (body as { label: string | null }).label

            return json(route, strip(found))
          }

          return json(route, found)
        }
        if (section.startsWith('comments')) {
          const list = (state.comments[current.id] ??= [])
          const commentId = section.split('/')[1]
          const action = section.split('/')[2]
          if (commentId === undefined) {
            if (method === 'POST') {
              counter += 1
              const created: MockComment = {
                id: `90000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
                author: ADA,
                body: (body as { body: unknown }).body,
                createdAt: new Date().toISOString(),
                editedAt: null,
                resolved: false,
                resolvedAt: null,
                resolvedBy: null,
              }
              list.push(created)

              return json(route, created, 201)
            }

            return json(route, { comments: list, nextCursor: null })
          }
          const found = list.find((c) => c.id === commentId)
          if (found === undefined) {
            return json(route, NOT_FOUND, 404)
          }
          if (action === 'resolve' || action === 'reopen') {
            found.resolved = action === 'resolve'
            found.resolvedBy = action === 'resolve' ? ADA : null

            return json(route, found)
          }
          if (method === 'DELETE') {
            state.comments[current.id] = list.filter((c) => c.id !== commentId)

            return route.fulfill({ status: 204 })
          }
          found.body = (body as { body: unknown }).body
          found.editedAt = new Date().toISOString()

          return json(route, found)
        }
        if (section.startsWith('attachments')) {
          const list = (state.attachments[current.id] ??= []) as { id: string }[]
          const attachmentId = section.split('/')[1]
          if (attachmentId === undefined) {
            if (method === 'POST') {
              counter += 1
              const created = {
                id: `a0000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
                fileName: 'envoi.png',
                contentType: 'image/png',
                size: 1024,
                sha256: 'y',
                uploader: ADA,
                createdAt: new Date().toISOString(),
              }
              list.push(created)

              return json(route, created, 201)
            }

            return json(route, { attachments: list })
          }
          if (method === 'DELETE') {
            state.attachments[current.id] = list.filter((a) => a.id !== attachmentId)

            return route.fulfill({ status: 204 })
          }

          return route.fulfill({ status: 200, contentType: 'image/png', body: '' })
        }
        if (section === 'references' || section === 'mentioned-in') {
          const others = state.pages
            .filter((p) => p.id !== current.id && p.spaceId === space.id)
            .slice(0, 1)

          return json(route, {
            items: others.map((p) => ({
              kind: 'page',
              id: p.id,
              title: p.title,
              pageKind: p.kind ?? 'page',
              icon: p.icon ?? null,
              iconColor: p.iconColor ?? null,
              spaceId: p.spaceId,
              spaceKey: space.key,
            })),
          })
        }
      }

      return route.fallback()
    },
  )

  return state
}

export { SAM }
