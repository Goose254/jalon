/*
 * Un faux site Confluence Cloud en mémoire, sur une adresse locale : les points d'accès v2 lus par l'import et le
 * point d'accès v1 des utilisateurs, la pagination par curseur (`_links.next` relatif), un 429 suivi d'un succès, une
 * redirection de pièce jointe. Il refuse tout ce qui n'est pas un GET authentifié.
 */

// -- Imports bibliothèques --
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

// -- Imports internes --
import { buildSite } from './fake-confluence-data.js'
import type { FakeFolder, FakePage, FakeSite } from './fake-confluence-data.js'

export const FAKE_EMAIL = 'importer@example.com'
export const FAKE_TOKEN = 'fake-token-value-0002'

const PAGE = 2

export type FakeRequest = { method: string; path: string; authorized: boolean }

export type FakeConfluence = {
  origin: string
  site: FakeSite
  requests: FakeRequest[]
  /** Remet les données d'origine du site. */
  reset: () => void
  close: () => Promise<void>
}

type Handler = (url: URL, response: ServerResponse) => void

const json = (response: ServerResponse, body: unknown, status = 200): void => {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

/** Une page de résultats à curseur : le curseur est le rang du premier résultat, le suivant est relatif. */
const cursorPage = <T>(items: readonly T[], url: URL, response: ServerResponse): void => {
  const at = Number(url.searchParams.get('cursor') ?? 0)
  const next = new URL(url)
  next.searchParams.set('cursor', String(at + PAGE))
  json(response, {
    results: items.slice(at, at + PAGE),
    _links: at + PAGE < items.length ? { next: `${next.pathname}${next.search}` } : {},
  })
}

const summary = (page: FakePage): object => ({
  id: page.id,
  title: page.title,
  status: 'current',
  spaceId: page.spaceId,
  parentId: page.parentId,
  parentType: page.parentId === null ? null : page.parentType,
  position: page.position,
  authorId: page.authorId,
  createdAt: page.createdAt,
  version: {
    number: page.versionNumber,
    authorId: page.versionAuthorId,
    createdAt: page.versionCreatedAt,
  },
})

const folderBody = (folder: FakeFolder): object => ({
  id: folder.id,
  type: 'folder',
  status: 'current',
  title: folder.title,
  spaceId: folder.spaceId,
  parentId: folder.parentId,
  parentType: folder.parentId === null ? null : folder.parentType,
  position: folder.position,
  authorId: folder.authorId,
  // Le vrai service rend la date de création d'un dossier en millisecondes, pas en texte.
  createdAt: Date.parse(folder.createdAt),
  version: { number: 1, authorId: folder.authorId, createdAt: folder.createdAt },
})

export const startFakeConfluence = async (
  overrides: Partial<FakeSite> = {},
): Promise<FakeConfluence> => {
  const requests: FakeRequest[] = []
  const throttled = new Set<string>()
  let origin = ''
  let site = buildSite('http://placeholder')
  const find = (id: string | undefined): FakePage | undefined =>
    site.pages.find((page) => page.id === id)
  const routes = (): [RegExp, Handler][] => [
    [
      /^\/wiki\/api\/v2\/spaces$/,
      (url, response) => {
        const status = url.searchParams.get('status')
        cursorPage(
          site.spaces.filter((space) => status === null || space.status === status),
          url,
          response,
        )
      },
    ],
    [
      /^\/wiki\/api\/v2\/spaces\/(\d+)\/pages$/,
      (url, response) =>
        cursorPage(
          site.pages.filter((page) => page.spaceId === url.pathname.split('/')[5]).map(summary),
          url,
          response,
        ),
    ],
    [
      /^\/wiki\/api\/v2\/pages\/(\d+)$/,
      (url, response) => {
        const page = find(url.pathname.split('/')[5])
        if (page === undefined) {
          response.writeHead(404)
          response.end()

          return
        }
        if (!throttled.has(page.id) && page.id === site.throttledPage) {
          throttled.add(page.id)
          response.writeHead(429, { 'retry-after': '0' })
          response.end()

          return
        }
        json(response, {
          ...summary(page),
          body: { storage: { representation: 'storage', value: page.body } },
        })
      },
    ],
    [
      /^\/wiki\/api\/v2\/pages\/(\d+)\/attachments$/,
      (url, response) =>
        cursorPage(
          site.attachments
            .filter((file) => file.pageId === url.pathname.split('/')[5])
            .map((file) => ({
              id: file.id,
              title: file.title,
              mediaType: file.mediaType,
              ...(file.size === null ? {} : { fileSize: file.size }),
              createdAt: file.createdAt,
              downloadLink: `/download/attachments/${file.pageId}/${encodeURIComponent(file.title)}?version=1&api=v2`,
              version: { number: 1, createdAt: file.createdAt, authorId: file.authorId },
            })),
          url,
          response,
        ),
    ],
    [
      /^\/wiki\/api\/v2\/pages\/(\d+)\/labels$/,
      (url, response) =>
        cursorPage(
          (find(url.pathname.split('/')[5])?.labels ?? []).map((name, index) => ({
            id: String(index),
            name,
            prefix: 'global',
          })),
          url,
          response,
        ),
    ],
    [
      /^\/wiki\/api\/v2\/pages\/(\d+)\/versions$/,
      (url, response) => {
        const page = find(url.pathname.split('/')[5])
        const all =
          page === undefined
            ? []
            : [
                {
                  number: page.versionNumber,
                  authorId: page.versionAuthorId,
                  createdAt: page.versionCreatedAt,
                  page: { title: page.title, body: { storage: { value: page.body } } },
                },
                ...Object.entries(page.earlier)
                  .map(([number, version]) => ({
                    number: Number(number),
                    authorId: version.authorId,
                    createdAt: version.createdAt,
                    page: { title: page.title, body: { storage: { value: version.body } } },
                  }))
                  .sort((a, b) => b.number - a.number),
              ]
        cursorPage(all, url, response)
      },
    ],
    [
      /^\/wiki\/api\/v2\/folders\/(\d+)$/,
      (url, response) => {
        const found = site.folders.find((entry) => entry.id === url.pathname.split('/')[5])
        if (found === undefined) {
          response.writeHead(404)
          response.end()

          return
        }
        json(response, folderBody(found))
      },
    ],
    [
      /^\/wiki\/api\/v2\/folders\/(\d+)\/direct-children$/,
      (url, response) => {
        const parent = url.pathname.split('/')[5]
        cursorPage(
          [
            ...site.pages
              .filter((entry) => entry.parentId === parent && entry.parentType === 'folder')
              .map((entry) => ({
                id: entry.id,
                type: 'page',
                status: 'current',
                title: entry.title,
                childPosition: entry.position,
              })),
            ...site.folders
              .filter((entry) => entry.parentId === parent && entry.parentType === 'folder')
              .map((entry) => ({
                id: entry.id,
                type: 'folder',
                status: 'current',
                title: entry.title,
                childPosition: entry.position,
              })),
          ],
          url,
          response,
        )
      },
    ],
    [
      /^\/wiki\/api\/v2\/folders\/(\d+)\/restriction-state$/,
      (url, response) =>
        json(response, {
          state:
            site.folders.find((entry) => entry.id === url.pathname.split('/')[5])?.restriction ==
            null
              ? 'OPEN'
              : 'VIEW_RESTRICTED',
        }),
    ],
    [
      /^\/wiki\/api\/v2\/folders\/(\d+)\/permissions$/,
      (url, response) => {
        const restriction = site.folders.find(
          (entry) => entry.id === url.pathname.split('/')[5],
        )?.restriction
        cursorPage(
          [
            ...(restriction?.users ?? []).map((principalId) => ({
              operation: 'read',
              principal: { principalType: 'user', principalId },
            })),
            ...(restriction?.groups ?? []).map((principalId) => ({
              operation: 'read',
              principal: { principalType: 'group', principalId },
            })),
          ],
          url,
          response,
        )
      },
    ],
    [
      /^\/wiki\/api\/v2\/pages\/(\d+)\/restriction-state$/,
      (url, response) =>
        json(response, {
          state: find(url.pathname.split('/')[5])?.restriction == null ? 'OPEN' : 'VIEW_RESTRICTED',
        }),
    ],
    [
      /^\/wiki\/api\/v2\/pages\/(\d+)\/permissions$/,
      (url, response) => {
        const restriction = find(url.pathname.split('/')[5])?.restriction
        cursorPage(
          [
            ...(restriction?.users ?? []).map((principalId) => ({
              operation: 'read',
              principal: { principalType: 'user', principalId },
            })),
            ...(restriction?.groups ?? []).map((principalId) => ({
              operation: 'read',
              principal: { principalType: 'group', principalId },
            })),
          ],
          url,
          response,
        )
      },
    ],
    [
      /^\/wiki\/rest\/api\/user$/,
      (url, response) => {
        const accountId = url.searchParams.get('accountId') ?? ''
        const user = site.users[accountId]
        if (user === undefined) {
          response.writeHead(404)
          response.end()

          return
        }
        json(response, {
          type: 'known',
          accountId,
          displayName: user.displayName,
          publicName: user.displayName,
        })
      },
    ],
    [
      /^\/wiki\/download\/attachments\/(\d+)\/(.+)$/,
      (url, response) => {
        const title = decodeURIComponent(url.pathname.split('/').slice(5).join('/'))
        const file = site.attachments.find(
          (entry) => entry.pageId === url.pathname.split('/')[4] && entry.title === title,
        )
        response.writeHead(303, { location: `/wiki/media-file/${file?.id ?? 'none'}` })
        response.end()
      },
    ],
    [
      /^\/wiki\/media-file\/([\w-]+)$/,
      (url, response) => {
        const id = url.pathname.split('/')[3] ?? ''
        if (site.failingFiles.includes(id)) {
          response.writeHead(500, { 'retry-after': '0' })
          response.end()

          return
        }
        const body = site.files[id]
        if (body === undefined) {
          response.writeHead(404)
          response.end()

          return
        }
        response.writeHead(200, { 'content-type': 'application/octet-stream' })
        response.end(body)
      },
    ],
  ]
  const handle = (request: IncomingMessage, response: ServerResponse): void => {
    const url = new URL(request.url ?? '/', origin)
    const authorized =
      request.headers.authorization ===
      `Basic ${Buffer.from(`${FAKE_EMAIL}:${FAKE_TOKEN}`).toString('base64')}`
    requests.push({ method: request.method ?? '', path: url.pathname, authorized })
    if (request.method !== 'GET') {
      response.writeHead(405)
      response.end()

      return
    }
    if (!authorized) {
      response.writeHead(401)
      response.end()

      return
    }
    const route = routes().find(([pattern]) => pattern.test(url.pathname))
    if (route === undefined) {
      response.writeHead(404)
      response.end()

      return
    }
    route[1](url, response)
  }
  const server: Server = createServer(handle)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  site = { ...buildSite(origin), ...overrides }

  return {
    origin,
    get site() {
      return site
    },
    requests,
    reset: () => {
      site = { ...buildSite(origin), ...overrides }
      throttled.clear()
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
