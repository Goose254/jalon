/*
 * Les appels de l'API REST v4 de GitLab dont l'application a besoin, chacun avec la forme de sa réponse validée. Le
 * client ne connaît ni la base ni les droits : il est construit pour une connexion et parle à elle seule.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { GitlabRequestError } from './gitlab-errors.js'
import type { GitlabRequester } from './gitlab-request.js'
import {
  branchSchema,
  commitSchema,
  hookSchema,
  mergeRequestSchema,
  projectSchema,
  releaseSchema,
  tagSchema,
  tokenSelfSchema,
  userSchema,
} from './gitlab-schemas.js'
import type {
  GitlabBranch,
  GitlabCommit,
  GitlabHook,
  GitlabMergeRequest,
  GitlabProject,
  GitlabRelease,
  GitlabTag,
  GitlabTokenSelf,
  GitlabUser,
} from './gitlab-schemas.js'
import { parseShape } from './shape.js'

/** Taille des pages demandées à GitLab (son maximum). */
export const PAGE_SIZE = 100
/** Commits relus par demande de fusion : autant que le détail d'un envoi par webhook. */
const COMMITS_PER_REQUEST = 20

/** Un projet se désigne par son identifiant numérique ou par son chemin, encodé dans l'adresse. */
const projectPath = (project: number | string): string =>
  `/projects/${encodeURIComponent(String(project))}`

/** Événements que le crochet d'un lien demande à GitLab, et eux seuls. */
const HOOK_EVENTS = {
  push_events: true,
  merge_requests_events: true,
  pipeline_events: true,
  tag_push_events: true,
  releases_events: true,
  issues_events: false,
  note_events: false,
  job_events: false,
  wiki_page_events: false,
  deployment_events: false,
} as const

export class GitlabClient {
  constructor(private readonly requester: GitlabRequester) {}

  get origin(): string {
    return this.requester.origin
  }

  async currentUser(): Promise<GitlabUser> {
    return parseShape(userSchema, await this.requester.json('GET', '/user'), 'GET /user')
  }

  /** Portées et échéance du jeton ; `null` quand cette version de GitLab ne l'expose pas ou le refuse. */
  async tokenInfo(): Promise<GitlabTokenSelf | null> {
    try {
      const body = await this.requester.json('GET', '/personal_access_tokens/self')

      return parseShape(tokenSelfSchema, body, 'GET /personal_access_tokens/self')
    } catch (error) {
      if (error instanceof GitlabRequestError && error.failure !== 'unreachable') {
        return null
      }
      throw error
    }
  }

  async project(project: number | string): Promise<GitlabProject> {
    const body = await this.requester.json('GET', projectPath(project))

    return parseShape(projectSchema, body, 'GET /projects/:id')
  }

  async createHook(project: number, url: string, secret: string): Promise<GitlabHook> {
    const body = await this.requester.json('POST', `${projectPath(project)}/hooks`, {
      body: {
        url,
        token: secret,
        enable_ssl_verification: url.startsWith('https:'),
        ...HOOK_EVENTS,
      },
    })

    return parseShape(hookSchema, body, 'POST /projects/:id/hooks')
  }

  async hook(project: number, hookId: number): Promise<GitlabHook> {
    const body = await this.requester.json('GET', `${projectPath(project)}/hooks/${hookId}`)

    return parseShape(hookSchema, body, 'GET /projects/:id/hooks/:hook')
  }

  /** Supprime le crochet ; GitLab répond de la même façon quand il n'existe plus. */
  async deleteHook(project: number, hookId: number): Promise<void> {
    await this.requester.json('DELETE', `${projectPath(project)}/hooks/${hookId}`)
  }

  async createBranch(project: number, name: string, ref: string): Promise<GitlabBranch> {
    const body = await this.requester.json('POST', `${projectPath(project)}/repository/branches`, {
      query: { branch: name, ref },
    })

    return parseShape(branchSchema, body, 'POST /projects/:id/repository/branches')
  }

  async branch(project: number, name: string): Promise<GitlabBranch> {
    const path = `${projectPath(project)}/repository/branches/${encodeURIComponent(name)}`

    return parseShape(branchSchema, await this.requester.json('GET', path), 'GET branch')
  }

  /** Une page de branches dont le nom correspond à l'expression (re2) ; une version qui l'ignore rend toutes les branches. */
  async branchesMatching(project: number, regex: string, page: number): Promise<GitlabBranch[]> {
    const body = await this.requester.json('GET', `${projectPath(project)}/repository/branches`, {
      query: { regex, per_page: PAGE_SIZE, page },
    })

    return parseShape(z.array(branchSchema), body, 'GET /projects/:id/repository/branches')
  }

  /** Les commits les plus récents d'une demande de fusion (une page). */
  async mergeRequestCommits(project: number, iid: number): Promise<GitlabCommit[]> {
    const body = await this.requester.json(
      'GET',
      `${projectPath(project)}/merge_requests/${iid}/commits`,
      { query: { per_page: COMMITS_PER_REQUEST } },
    )

    return parseShape(z.array(commitSchema), body, 'GET /projects/:id/merge_requests/:iid/commits')
  }

  async createMergeRequest(
    project: number,
    input: { source: string; target: string; title: string; description: string },
  ): Promise<GitlabMergeRequest> {
    const body = await this.requester.json('POST', `${projectPath(project)}/merge_requests`, {
      body: {
        source_branch: input.source,
        target_branch: input.target,
        title: input.title,
        description: input.description,
      },
    })

    return parseShape(mergeRequestSchema, body, 'POST /projects/:id/merge_requests')
  }

  /** Une page de demandes de fusion mises à jour depuis `since`, de la plus ancienne à la plus récente. */
  async mergeRequestsUpdatedSince(
    project: number,
    since: Date,
    page: number,
  ): Promise<GitlabMergeRequest[]> {
    const body = await this.requester.json('GET', `${projectPath(project)}/merge_requests`, {
      query: {
        state: 'all',
        updated_after: since.toISOString(),
        order_by: 'updated_at',
        sort: 'asc',
        per_page: PAGE_SIZE,
        page,
      },
    })

    return parseShape(z.array(mergeRequestSchema), body, 'GET /projects/:id/merge_requests')
  }

  /** Une page d'étiquettes, de la plus récemment mise à jour à la plus ancienne. */
  async tags(project: number, page: number): Promise<GitlabTag[]> {
    const body = await this.requester.json('GET', `${projectPath(project)}/repository/tags`, {
      query: { order_by: 'updated', sort: 'desc', per_page: PAGE_SIZE, page },
    })

    return parseShape(z.array(tagSchema), body, 'GET /projects/:id/repository/tags')
  }

  async tag(project: number, name: string): Promise<GitlabTag> {
    const path = `${projectPath(project)}/repository/tags/${encodeURIComponent(name)}`

    return parseShape(tagSchema, await this.requester.json('GET', path), 'GET tag')
  }

  async createRelease(
    project: number,
    input: { tag: string; name: string; description: string; releasedAt: Date },
  ): Promise<GitlabRelease> {
    const body = await this.requester.json('POST', `${projectPath(project)}/releases`, {
      body: {
        tag_name: input.tag,
        name: input.name,
        description: input.description,
        released_at: input.releasedAt.toISOString(),
      },
    })

    return parseShape(releaseSchema, body, 'POST /projects/:id/releases')
  }
}
