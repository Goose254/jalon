/*
 * Le client Confluence Cloud (API REST v2, et v1 pour le seul nom d'un utilisateur) : chaque point d'accès lu par
 * l'import est écrit ici, avec la forme de sa réponse. Aucune écriture vers Confluence n'existe dans ce module.
 */

// -- Imports bibliothèques --
import { Readable } from 'node:stream'

import type { ZodType } from 'zod'

// -- Imports internes --
import {
  attachmentSchema,
  childSchema,
  cursorPage,
  folderSchema,
  labelSchema,
  pageSchema,
  pageSummarySchema,
  pageVersionSchema,
  permissionSchema,
  restrictionStateSchema,
  spaceSchema,
  userSchema,
} from './confluence-schemas.js'
import type {
  ConfluenceAttachment,
  ConfluenceFolder,
  ConfluencePage,
  ConfluenceSpace,
  ConfluenceUser,
  ConfluenceVersion,
  FolderChild,
  PageSummary,
} from './confluence-schemas.js'
import { JiraRequestError, JiraShapeError } from '../jira/jira-errors.js'
import type { JiraRequester, Query } from '../jira/jira-request.js'

const V2 = '/wiki/api/v2'

/** Les chemins lus, seuls points d'accès que l'import appelle. */
export const ENDPOINTS = {
  spaces: `${V2}/spaces`,
  spacePages: (spaceId: string): string => `${V2}/spaces/${encodeURIComponent(spaceId)}/pages`,
  page: (id: string): string => `${V2}/pages/${encodeURIComponent(id)}`,
  attachments: (id: string): string => `${V2}/pages/${encodeURIComponent(id)}/attachments`,
  labels: (id: string): string => `${V2}/pages/${encodeURIComponent(id)}/labels`,
  versions: (id: string): string => `${V2}/pages/${encodeURIComponent(id)}/versions`,
  restrictionState: (id: string): string =>
    `${V2}/pages/${encodeURIComponent(id)}/restriction-state`,
  permissions: (id: string): string => `${V2}/pages/${encodeURIComponent(id)}/permissions`,
  folder: (id: string): string => `${V2}/folders/${encodeURIComponent(id)}`,
  folderChildren: (id: string): string => `${V2}/folders/${encodeURIComponent(id)}/direct-children`,
  folderRestrictionState: (id: string): string =>
    `${V2}/folders/${encodeURIComponent(id)}/restriction-state`,
  folderPermissions: (id: string): string => `${V2}/folders/${encodeURIComponent(id)}/permissions`,
  user: '/wiki/rest/api/user',
} as const

/** Ce qui porte des restrictions dans l'arbre : une page ou un dossier, chacun avec ses points d'accès. */
export type ContentKind = 'page' | 'folder'

const PAGE = 100
const VERSION_PAGE = 25
/** Garde-fou : un curseur qui ne finit jamais s'arrête ici. */
const MAX_REQUESTS = 20_000

/** Les restrictions d'une page : leur état et les personnes listées (comptes et nombre de groupes). */
export type PageRestrictions = {
  state: 'open' | 'restricted' | 'unknown'
  accountIds: string[]
  groups: number
}

export class ConfluenceClient {
  constructor(private readonly http: JiraRequester) {}

  /** L'origine du site : les liens absolus qui la portent sont ceux de ce site. */
  get origin(): string {
    return this.http.origin
  }

  private async read<T>(path: string, schema: ZodType<T>, query?: Query): Promise<T> {
    const raw = await this.http.getJson(path, query)
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      const where = parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.') || 'response'} (${issue.message})`)
        .join(', ')

      throw new JiraShapeError(`GET ${new URL(path, this.http.origin).pathname}`, where)
    }

    return parsed.data
  }

  /** Tous les résultats d'un point d'accès à curseur, page par page ; la suite est l'adresse relative donnée par le site. */
  private async *paged<T>(path: string, schema: ZodType<T>, query: Query): AsyncGenerator<T[]> {
    const page = cursorPage(schema)
    let next: string | null = null
    for (let requests = 0; requests < MAX_REQUESTS; requests += 1) {
      const body: { results: T[]; _links?: { next?: string | null } | null } = await this.read(
        next ?? path,
        page,
        next === null ? query : undefined,
      )
      yield body.results
      next = body._links?.next ?? null
      if (next === null || body.results.length === 0) {
        return
      }
    }
  }

  private async all<T>(path: string, schema: ZodType<T>, query: Query): Promise<T[]> {
    const found: T[] = []
    for await (const batch of this.paged(path, schema, query)) {
      found.push(...batch)
    }

    return found
  }

  /** Vérifie les identifiants ; échoue avec 401 sur un courriel ou un jeton refusé. */
  async checkCredentials(): Promise<void> {
    await this.read(ENDPOINTS.spaces, cursorPage(spaceSchema), { limit: 1 })
  }

  /** Les espaces visibles, courants puis archivés. */
  async spaces(): Promise<ConfluenceSpace[]> {
    const current = await this.all(ENDPOINTS.spaces, spaceSchema, {
      status: 'current',
      limit: PAGE,
    })
    const archived = await this.all(ENDPOINTS.spaces, spaceSchema, {
      status: 'archived',
      limit: PAGE,
    })

    return [...current, ...archived]
  }

  /** Les pages courantes d'un espace, sans corps, par lots. */
  pages(spaceId: string): AsyncGenerator<PageSummary[]> {
    return this.paged(ENDPOINTS.spacePages(spaceId), pageSummarySchema, {
      status: 'current',
      limit: PAGE,
    })
  }

  /** Une page avec son corps au format de stockage. */
  page(id: string): Promise<ConfluencePage> {
    return this.read(ENDPOINTS.page(id), pageSchema, { 'body-format': 'storage' })
  }

  attachments(pageId: string): Promise<ConfluenceAttachment[]> {
    return this.all(ENDPOINTS.attachments(pageId), attachmentSchema, {
      status: 'current',
      limit: PAGE,
    })
  }

  async labels(pageId: string): Promise<string[]> {
    const labels = await this.all(ENDPOINTS.labels(pageId), labelSchema, { limit: PAGE })

    return labels.map((label) => label.name)
  }

  /** Les `count` versions les plus récentes d'une page, avec leur corps, de la plus récente à la plus ancienne. */
  async versions(pageId: string, count: number): Promise<ConfluenceVersion[]> {
    const found: ConfluenceVersion[] = []
    for await (const batch of this.paged(ENDPOINTS.versions(pageId), pageVersionSchema, {
      'body-format': 'storage',
      sort: '-modified-date',
      limit: VERSION_PAGE,
    })) {
      found.push(...batch)
      if (found.length >= count) {
        break
      }
    }

    return found.slice(0, count)
  }

  /**
   * Un dossier ; `null` quand le site ne le rend pas (403, 404) : il n'est alors pas lu, et les pages qu'il porte
   * passent à la racine. L'API v2 ne liste pas les dossiers d'un espace : on les trouve par le parent des pages.
   */
  async folder(id: string): Promise<ConfluenceFolder | null> {
    try {
      return await this.read(ENDPOINTS.folder(id), folderSchema)
    } catch (error) {
      if (error instanceof JiraRequestError && [403, 404].includes(error.status)) {
        return null
      }
      throw error
    }
  }

  /** Les enfants directs d'un dossier : pages, dossiers et autres contenus, sans détail. */
  folderChildren(id: string): Promise<FolderChild[]> {
    return this.all(ENDPOINTS.folderChildren(id), childSchema, { limit: PAGE })
  }

  /**
   * Les restrictions d'une page ou d'un dossier. Un état que le site refuse de donner (403, 404) est `unknown` :
   * l'import le traite comme une restriction, par défaut fermé.
   */
  async restrictions(id: string, kind: ContentKind = 'page'): Promise<PageRestrictions> {
    const stateEndpoint =
      kind === 'folder' ? ENDPOINTS.folderRestrictionState : ENDPOINTS.restrictionState
    const permissionsEndpoint =
      kind === 'folder' ? ENDPOINTS.folderPermissions : ENDPOINTS.permissions
    let state: string
    try {
      state = (await this.read(stateEndpoint(id), restrictionStateSchema)).state
    } catch (error) {
      if (error instanceof JiraRequestError && [403, 404].includes(error.status)) {
        return { state: 'unknown', accountIds: [], groups: 0 }
      }
      throw error
    }
    if (state === 'OPEN') {
      return { state: 'open', accountIds: [], groups: 0 }
    }
    const principals = (
      await this.all(permissionsEndpoint(id), permissionSchema, { limit: PAGE }).catch(
        (error: unknown) => {
          if (error instanceof JiraRequestError && [403, 404].includes(error.status)) {
            return []
          }
          throw error
        },
      )
    ).map((permission) => permission.principal)

    return {
      state: 'restricted',
      accountIds: [
        ...new Set(
          principals.filter((who) => who.principalType === 'user').map((who) => who.principalId),
        ),
      ],
      groups: principals.filter((who) => who.principalType === 'group').length,
    }
  }

  /** Le nom d'un compte ; `null` quand le site ne le donne pas (compte inconnu ou profil caché). */
  async user(accountId: string): Promise<ConfluenceUser | null> {
    try {
      return await this.read(ENDPOINTS.user, userSchema, { accountId })
    } catch (error) {
      if (error instanceof JiraRequestError && [400, 403, 404].includes(error.status)) {
        return null
      }
      throw error
    }
  }

  /** Le contenu d'une pièce jointe en flux, depuis le lien de téléchargement donné par le site. */
  async attachment(downloadLink: string): Promise<Readable> {
    // Le lien est relatif au dossier `/wiki` du site, ou déjà complet.
    const address =
      downloadLink.startsWith('/wiki/') || /^https?:\/\//.test(downloadLink)
        ? downloadLink
        : `/wiki${downloadLink}`
    const response = await this.http.getContent(address)
    if (response.body === null) {
      throw new JiraShapeError(`GET ${new URL(address, this.http.origin).pathname}`, 'empty body')
    }

    return Readable.fromWeb(response.body)
  }
}
