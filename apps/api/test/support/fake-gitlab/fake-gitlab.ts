/*
 * Une fausse instance GitLab en mémoire, sur une adresse locale : l'API REST v4 dont l'application se sert (utilisateur,
 * jeton, projets, crochets, branches, demandes de fusion, étiquettes, publications), avec des données inventées. Elle
 * refuse toute requête sans le bon jeton dans `PRIVATE-TOKEN` et note chaque requête reçue, pour que les tests voient ce
 * qui part vers GitLab.
 */

// -- Imports bibliothèques --
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export const FAKE_TOKEN = 'glpat-fake-token-value-0001'
export const FAKE_BOT = { id: 900, username: 'jalon-bot', name: 'Jalon Bot' }

export type FakeHook = { id: number; url: string; token: string; alert_status: string }
export type FakeBranch = { name: string; web_url: string; commit: { id: string } }
export type FakeMergeRequest = {
  id: number
  iid: number
  title: string
  description: string
  state: string
  source_branch: string
  target_branch: string
  web_url: string
  updated_at: string
  merged_at: string | null
  author: { id: number }
  merge_user: { id: number } | null
  closed_by: { id: number } | null
}
export type FakeTag = {
  name: string
  target: string
  created_at: string
  release: { tag_name: string } | null
}
export type FakeRelease = {
  tag_name: string
  name: string
  released_at: string
  description: string
}
export type FakeProject = {
  id: number
  name: string
  path_with_namespace: string
  web_url: string
  default_branch: string
  hooks: FakeHook[]
  branches: Map<string, FakeBranch>
  mergeRequests: FakeMergeRequest[]
  tags: FakeTag[]
  releases: FakeRelease[]
}

export type FakeRequest = {
  method: string
  path: string
  query: URLSearchParams
  token: string | undefined
  body: Record<string, unknown> | null
}

export type FakeGitlab = {
  origin: string
  requests: FakeRequest[]
  projects: Map<number, FakeProject>
  /** Réponses forcées : `METHODE chemin` vers un statut, servi une fois puis oublié. */
  failOnce: Map<string, number>
  /** Réponses forcées de façon durable. */
  failAlways: Map<string, number>
  /** Quand faux, `personal_access_tokens/self` répond 404, comme une version plus ancienne. */
  exposesTokenInfo: boolean
  tokenScopes: string[]
  addProject: (id: number, path: string, defaultBranch?: string) => FakeProject
  addMergeRequest: (
    project: FakeProject,
    input: Partial<FakeMergeRequest> & { iid: number },
  ) => FakeMergeRequest
  reset: () => void
  close: () => Promise<void>
}

const json = (response: ServerResponse, body: unknown, status = 200): void => {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

const readBody = async (request: IncomingMessage): Promise<Record<string, unknown> | null> => {
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    chunks.push(chunk as Buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8')

  return text === '' ? null : (JSON.parse(text) as Record<string, unknown>)
}

export const startFakeGitlab = async (): Promise<FakeGitlab> => {
  const requests: FakeRequest[] = []
  let origin = ''
  let projects = new Map<number, FakeProject>()
  let nextHook = 1
  let nextMr = 1000
  const state: Pick<FakeGitlab, 'failOnce' | 'failAlways' | 'exposesTokenInfo' | 'tokenScopes'> = {
    failOnce: new Map(),
    failAlways: new Map(),
    exposesTokenInfo: true,
    tokenScopes: ['api'],
  }

  const find = (ref: string): FakeProject | undefined => {
    const decoded = decodeURIComponent(ref)

    return [...projects.values()].find(
      (project) => String(project.id) === decoded || project.path_with_namespace === decoded,
    )
  }

  const addProject = (id: number, path: string, defaultBranch = 'main'): FakeProject => {
    const project: FakeProject = {
      id,
      name: path.split('/').at(-1) ?? path,
      path_with_namespace: path,
      web_url: `${origin}/${path}`,
      default_branch: defaultBranch,
      hooks: [],
      branches: new Map(),
      mergeRequests: [],
      tags: [],
      releases: [],
    }
    project.branches.set(defaultBranch, {
      name: defaultBranch,
      web_url: `${project.web_url}/-/tree/${defaultBranch}`,
      commit: { id: 'a'.repeat(40) },
    })
    projects.set(id, project)

    return project
  }

  const addMergeRequest = (
    project: FakeProject,
    input: Partial<FakeMergeRequest> & { iid: number },
  ): FakeMergeRequest => {
    const mr: FakeMergeRequest = {
      id: nextMr++,
      title: 'Une demande',
      description: '',
      state: 'opened',
      source_branch: 'feature',
      target_branch: project.default_branch,
      web_url: `${project.web_url}/-/merge_requests/${input.iid}`,
      updated_at: new Date().toISOString(),
      merged_at: null,
      author: { id: 1 },
      merge_user: null,
      closed_by: null,
      ...input,
    }
    project.mergeRequests.push(mr)

    return mr
  }

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = new URL(request.url ?? '/', origin)
    const method = request.method ?? 'GET'
    const rawToken = request.headers['private-token']
    const token = typeof rawToken === 'string' ? rawToken : undefined
    const body = await readBody(request)
    requests.push({ method, path: url.pathname, query: url.searchParams, token, body })
    if (token !== FAKE_TOKEN) {
      json(response, { message: '401 Unauthorized' }, 401)

      return
    }
    const key = `${method} ${url.pathname}`
    const once = state.failOnce.get(key)
    if (once !== undefined) {
      state.failOnce.delete(key)
      response.writeHead(once, once === 429 ? { 'retry-after': '0' } : {})
      response.end()

      return
    }
    const always = state.failAlways.get(key)
    if (always !== undefined) {
      json(response, { message: 'forced failure' }, always)

      return
    }
    route(method, url, body, response)
  }

  const route = (
    method: string,
    url: URL,
    body: Record<string, unknown> | null,
    response: ServerResponse,
  ): void => {
    const path = url.pathname.replace(/^\/api\/v4/, '')
    if (method === 'GET' && path === '/user') {
      json(response, { ...FAKE_BOT, state: 'active' })

      return
    }
    if (method === 'GET' && path === '/personal_access_tokens/self') {
      if (!state.exposesTokenInfo) {
        json(response, { message: '404 Not Found' }, 404)

        return
      }
      json(response, { id: 5, scopes: state.tokenScopes, expires_at: '2027-01-31', active: true })

      return
    }
    const match = /^\/projects\/([^/]+)(\/.*)?$/.exec(path)
    const project = match === null ? undefined : find(match[1] as string)
    if (match === null || project === undefined) {
      json(response, { message: '404 Project Not Found' }, 404)

      return
    }
    projectRoute(method, match[2] ?? '', url, body, project, response)
  }

  const projectRoute = (
    method: string,
    rest: string,
    url: URL,
    body: Record<string, unknown> | null,
    project: FakeProject,
    response: ServerResponse,
  ): void => {
    const hooks = /^\/hooks(?:\/(\d+))?$/.exec(rest)
    if (rest === '' && method === 'GET') {
      json(response, publicProject(project))
    } else if (hooks !== null) {
      hookRoute(method, hooks[1], body, project, response)
    } else if (rest.startsWith('/repository/branches') || rest.startsWith('/merge_requests')) {
      codeRoute(method, rest, url, body, project, response)
    } else if (rest.startsWith('/repository/tags') || rest.startsWith('/releases')) {
      tagRoute(method, rest, url, body, project, response)
    } else {
      json(response, { message: '404 Not Found' }, 404)
    }
  }

  const hookRoute = (
    method: string,
    id: string | undefined,
    body: Record<string, unknown> | null,
    project: FakeProject,
    response: ServerResponse,
  ): void => {
    if (method === 'POST' && id === undefined) {
      const hook: FakeHook = {
        id: nextHook++,
        url: String(body?.['url']),
        token: String(body?.['token']),
        alert_status: 'executable',
      }
      project.hooks.push(hook)
      json(
        response,
        { id: hook.id, url: hook.url, alert_status: hook.alert_status, ...body, token: undefined },
        201,
      )

      return
    }
    const hook = project.hooks.find((candidate) => String(candidate.id) === id)
    if (method === 'GET' && hook !== undefined) {
      json(response, { id: hook.id, url: hook.url, alert_status: hook.alert_status })
    } else if (method === 'DELETE') {
      project.hooks = project.hooks.filter((candidate) => candidate !== hook)
      response.writeHead(204)
      response.end()
    } else {
      json(response, { message: '404 Not Found' }, 404)
    }
  }

  const codeRoute = (
    method: string,
    rest: string,
    url: URL,
    body: Record<string, unknown> | null,
    project: FakeProject,
    response: ServerResponse,
  ): void => {
    if (method === 'POST' && rest === '/repository/branches') {
      const name = url.searchParams.get('branch') ?? ''
      const ref = url.searchParams.get('ref') ?? ''
      if (project.branches.has(name)) {
        json(response, { message: 'Branch already exists' }, 400)
      } else if (!project.branches.has(ref)) {
        json(response, { message: `Invalid reference name: ${ref}` }, 400)
      } else {
        const created = {
          name,
          web_url: `${project.web_url}/-/tree/${name}`,
          commit: { id: 'b'.repeat(40) },
        }
        project.branches.set(name, created)
        json(response, created, 201)
      }
    } else if (method === 'GET' && rest.startsWith('/repository/branches/')) {
      const branch = project.branches.get(
        decodeURIComponent(rest.slice('/repository/branches/'.length)),
      )
      json(
        response,
        branch ?? { message: '404 Branch Not Found' },
        branch === undefined ? 404 : 200,
      )
    } else if (method === 'POST' && rest === '/merge_requests') {
      const source = String(body?.['source_branch'])
      if (
        project.mergeRequests.some((mr) => mr.source_branch === source && mr.state === 'opened')
      ) {
        json(
          response,
          { message: ['Another open merge request already exists for this source branch'] },
          409,
        )

        return
      }
      const created = addMergeRequest(project, {
        iid: project.mergeRequests.length + 1,
        title: String(body?.['title']),
        description: String(body?.['description'] ?? ''),
        source_branch: source,
        target_branch: String(body?.['target_branch']),
        author: { id: FAKE_BOT.id },
      })
      json(response, created, 201)
    } else if (method === 'GET' && rest === '/merge_requests') {
      const since = new Date(url.searchParams.get('updated_after') ?? 0).getTime()
      const page = Number(url.searchParams.get('page') ?? 1)
      const size = Number(url.searchParams.get('per_page') ?? 20)
      const all = project.mergeRequests
        .filter((mr) => new Date(mr.updated_at).getTime() >= since)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
      json(response, all.slice((page - 1) * size, page * size))
    } else {
      json(response, { message: '404 Not Found' }, 404)
    }
  }

  const tagRoute = (
    method: string,
    rest: string,
    url: URL,
    body: Record<string, unknown> | null,
    project: FakeProject,
    response: ServerResponse,
  ): void => {
    if (method === 'GET' && rest === '/repository/tags') {
      const page = Number(url.searchParams.get('page') ?? 1)
      const size = Number(url.searchParams.get('per_page') ?? 20)
      const all = [...project.tags].sort((a, b) => b.created_at.localeCompare(a.created_at))
      json(response, all.slice((page - 1) * size, page * size))
    } else if (method === 'GET' && rest.startsWith('/repository/tags/')) {
      const tag = project.tags.find(
        (t) => t.name === decodeURIComponent(rest.slice('/repository/tags/'.length)),
      )
      json(response, tag ?? { message: '404 Tag Not Found' }, tag === undefined ? 404 : 200)
    } else if (method === 'POST' && rest === '/releases') {
      const name = String(body?.['tag_name'])
      if (!project.tags.some((tag) => tag.name === name)) {
        json(response, { message: '404 Not Found' }, 404)
      } else if (project.releases.some((release) => release.tag_name === name)) {
        json(response, { message: 'Release already exists' }, 409)
      } else {
        const release: FakeRelease = {
          tag_name: name,
          name: String(body?.['name']),
          released_at: String(body?.['released_at']),
          description: String(body?.['description'] ?? ''),
        }
        project.releases.push(release)
        json(response, release, 201)
      }
    } else {
      json(response, { message: '404 Not Found' }, 404)
    }
  }

  const publicProject = (project: FakeProject): Record<string, unknown> => ({
    id: project.id,
    name: project.name,
    path_with_namespace: project.path_with_namespace,
    web_url: project.web_url,
    default_branch: project.default_branch,
  })

  const server: Server = createServer((request, response) => {
    void handle(request, response)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  return {
    origin,
    requests,
    get projects() {
      return projects
    },
    failOnce: state.failOnce,
    failAlways: state.failAlways,
    get exposesTokenInfo() {
      return state.exposesTokenInfo
    },
    set exposesTokenInfo(value: boolean) {
      state.exposesTokenInfo = value
    },
    get tokenScopes() {
      return state.tokenScopes
    },
    set tokenScopes(value: string[]) {
      state.tokenScopes = value
    },
    addProject,
    addMergeRequest,
    reset: () => {
      projects = new Map()
      requests.length = 0
      state.failOnce.clear()
      state.failAlways.clear()
      state.exposesTokenInfo = true
      state.tokenScopes = ['api']
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
