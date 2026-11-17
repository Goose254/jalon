/*
 * Un faux site Jira Cloud en mémoire, sur une adresse locale : des données inventées, la pagination, un 429 suivi
 * d'un succès, une redirection de pièce jointe. Il refuse tout ce qui n'est pas un GET authentifié.
 */

// -- Imports bibliothèques --
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

// -- Imports internes --
import { buildSite } from './fake-jira-data.js'
import type { FakeSite } from './fake-jira-data.js'

export const FAKE_EMAIL = 'importer@example.com'
export const FAKE_TOKEN = 'fake-token-value-0001'

const PAGE = 2

export type FakeRequest = { method: string; path: string; authorized: boolean }

export type FakeJira = {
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

const paged = <T>(items: readonly T[], url: URL): { slice: T[]; startAt: number } => {
  const startAt = Number(url.searchParams.get('startAt') ?? 0)

  return { slice: items.slice(startAt, startAt + PAGE), startAt }
}

export const startFakeJira = async (overrides: Partial<FakeSite> = {}): Promise<FakeJira> => {
  const requests: FakeRequest[] = []
  const throttled = new Set<string>()
  let origin = ''
  let site = buildSite('http://placeholder')
  const routes = (): [RegExp, Handler][] => [
    [/^\/rest\/api\/3\/myself$/, (_url, response) => json(response, { accountId: 'acc-importer' })],
    [
      /^\/rest\/api\/3\/project\/search$/,
      (url, response) => {
        const keys = url.searchParams.getAll('keys')
        const withLead = (url.searchParams.get('expand') ?? '').includes('lead')
        const values = site.projects
          .filter((project) => keys.length === 0 || keys.includes(project.key))
          .map(({ lead, ...project }) => (withLead ? { ...project, lead } : project))
        json(response, { values, isLast: true })
      },
    ],
    [/^\/rest\/api\/3\/field$/, (_url, response) => json(response, site.fields)],
    [
      /^\/rest\/api\/3\/search\/jql$/,
      (url, response) => {
        const key = /project = "([A-Z0-9_]+)"/.exec(url.searchParams.get('jql') ?? '')?.[1] ?? ''
        const issues = site.issues.filter((issue) => issue.key.startsWith(`${key}-`))
        const at = Number(url.searchParams.get('nextPageToken') ?? 0)
        const slice = issues.slice(at, at + PAGE)
        const next = at + PAGE
        json(response, {
          issues: slice,
          ...(next < issues.length ? { nextPageToken: String(next) } : { isLast: true }),
        })
      },
    ],
    [
      /^\/rest\/api\/3\/issue\/([A-Z0-9]+-\d+)\/comment$/,
      (url, response) => {
        const key = url.pathname.split('/')[5] ?? ''
        if (!throttled.has(key) && key === site.throttledIssue) {
          throttled.add(key)
          response.writeHead(429, { 'retry-after': '0' })
          response.end()

          return
        }
        const all = site.comments[key] ?? []
        const { slice, startAt } = paged(all, url)
        json(response, { comments: slice, startAt, total: all.length, maxResults: PAGE })
      },
    ],
    [
      /^\/rest\/api\/3\/issue\/([A-Z0-9]+-\d+)\/changelog$/,
      (url, response) => {
        const all = site.changelog[url.pathname.split('/')[5] ?? ''] ?? []
        const { slice, startAt } = paged(all, url)
        json(response, {
          values: slice,
          startAt,
          total: all.length,
          maxResults: PAGE,
          isLast: startAt + PAGE >= all.length,
        })
      },
    ],
    [
      /^\/rest\/api\/3\/issue\/([A-Z0-9]+-\d+)\/watchers$/,
      (url, response) =>
        json(response, { watchers: site.watchers[url.pathname.split('/')[5] ?? ''] ?? [] }),
    ],
    [
      /^\/rest\/api\/3\/attachment\/content\/(\w+)$/,
      (url, response) => {
        response.writeHead(303, {
          location: `/secure/attachment-file/${url.pathname.split('/')[6]}`,
        })
        response.end()
      },
    ],
    [
      /^\/secure\/attachment-file\/(\w+)$/,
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
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
