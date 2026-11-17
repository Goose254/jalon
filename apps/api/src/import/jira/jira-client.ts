/*
 * Le client Jira Cloud (API REST version 3) : chaque point d'accès lu par l'import est écrit ici, avec la forme de sa
 * réponse. Aucune écriture vers Jira n'existe dans ce module.
 */

// -- Imports bibliothèques --
import { Readable } from 'node:stream'

import type { ZodType } from 'zod'

// -- Imports internes --
import { JiraRequestError, JiraShapeError } from './jira-errors.js'
import type { JiraRequester, Query } from './jira-request.js'
import {
  changelogPageSchema,
  commentPageSchema,
  fieldListSchema,
  issuePageSchema,
  myselfSchema,
  projectPageSchema,
  watchersSchema,
} from './jira-schemas.js'
import type {
  JiraComment,
  JiraFieldDefinition,
  JiraHistory,
  JiraIssue,
  JiraPerson,
  JiraProject,
} from './jira-schemas.js'

/** Les chemins lus, seuls points d'accès que l'import appelle. */
export const ENDPOINTS = {
  myself: '/rest/api/3/myself',
  projects: '/rest/api/3/project/search',
  fields: '/rest/api/3/field',
  search: '/rest/api/3/search/jql',
  comments: (key: string): string => `/rest/api/3/issue/${encodeURIComponent(key)}/comment`,
  changelog: (key: string): string => `/rest/api/3/issue/${encodeURIComponent(key)}/changelog`,
  watchers: (key: string): string => `/rest/api/3/issue/${encodeURIComponent(key)}/watchers`,
} as const

const PAGE = 100
const PROJECT_PAGE = 50

export class JiraClient {
  constructor(private readonly http: JiraRequester) {}

  private async read<T>(path: string, schema: ZodType<T>, query?: Query): Promise<T> {
    const raw = await this.http.getJson(path, query)
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      const where = parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.') || 'response'} (${issue.message})`)
        .join(', ')

      throw new JiraShapeError(`GET ${path}`, where)
    }

    return parsed.data
  }

  /** Vérifie les identifiants ; échoue avec 401 sur un courriel ou un jeton refusé. */
  async checkCredentials(): Promise<void> {
    await this.read(ENDPOINTS.myself, myselfSchema)
  }

  /** Les projets visibles, ou seulement ceux de `keys` ; une clé absente de la réponse est une erreur. */
  async projects(keys: readonly string[]): Promise<JiraProject[]> {
    const found: JiraProject[] = []
    for (let startAt = 0; ; startAt += PROJECT_PAGE) {
      const page = await this.read(ENDPOINTS.projects, projectPageSchema, {
        startAt,
        maxResults: PROJECT_PAGE,
        orderBy: 'key',
        expand: 'lead',
        ...(keys.length > 0 ? { keys } : {}),
      })
      found.push(...page.values)
      if (page.isLast === true || page.values.length === 0) {
        break
      }
    }
    const missing = keys.filter((key) => !found.some((project) => project.key === key))
    if (missing.length > 0) {
      throw new JiraRequestError(
        404,
        ENDPOINTS.projects,
        `project not found: ${missing.join(', ')}`,
      )
    }

    return found
  }

  /** Les définitions de champs du site, pour classer les champs personnalisés. */
  fieldDefinitions(): Promise<JiraFieldDefinition[]> {
    return this.read(ENDPOINTS.fields, fieldListSchema)
  }

  /** Tous les tickets d'un projet, page par page (recherche à jeton de page). */
  async *issues(projectKey: string): AsyncGenerator<JiraIssue[]> {
    let token: string | undefined
    do {
      const page = await this.read(ENDPOINTS.search, issuePageSchema, {
        jql: `project = "${projectKey}" ORDER BY key ASC`,
        fields: '*all,-comment',
        maxResults: PAGE,
        ...(token === undefined ? {} : { nextPageToken: token }),
      })
      yield page.issues
      token = page.isLast === true ? undefined : (page.nextPageToken ?? undefined)
    } while (token !== undefined)
  }

  async comments(issueKey: string): Promise<JiraComment[]> {
    const all: JiraComment[] = []
    for (let startAt = 0; ;) {
      const page = await this.read(ENDPOINTS.comments(issueKey), commentPageSchema, {
        startAt,
        maxResults: PAGE,
        orderBy: 'created',
      })
      all.push(...page.comments)
      startAt += page.comments.length
      if (page.comments.length === 0 || startAt >= page.total) {
        return all
      }
    }
  }

  async changelog(issueKey: string): Promise<JiraHistory[]> {
    const all: JiraHistory[] = []
    for (let startAt = 0; ;) {
      const page = await this.read(ENDPOINTS.changelog(issueKey), changelogPageSchema, {
        startAt,
        maxResults: PAGE,
      })
      all.push(...page.values)
      startAt += page.values.length
      if (page.isLast === true || page.values.length === 0 || startAt >= page.total) {
        return all
      }
    }
  }

  /** Les observateurs ; un refus d'accès (403) donne une liste vide : la liste est réservée à certains droits. */
  async watchers(issueKey: string): Promise<JiraPerson[]> {
    try {
      return (await this.read(ENDPOINTS.watchers(issueKey), watchersSchema)).watchers
    } catch (error) {
      if (error instanceof JiraRequestError && error.status === 403) {
        return []
      }
      throw error
    }
  }

  /** Le contenu d'une pièce jointe en flux ; l'adresse est celle que Jira donne dans `content`. */
  async attachment(address: string): Promise<Readable> {
    const response = await this.http.getContent(address)
    if (response.body === null) {
      throw new JiraShapeError(`GET ${new URL(address, this.http.origin).pathname}`, 'empty body')
    }

    return Readable.fromWeb(response.body)
  }
}
