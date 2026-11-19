/*
 * Couche HTTP du lien avec GitLab : tout ce que l'application envoie à une instance passe par ici. Jamais une adresse hors
 * de l'origine de la connexion, aucune redirection suivie, HTTPS exigé en production, jeton envoyé seulement dans
 * l'en-tête que GitLab attend, cadence plafonnée, nouvel essai espacé sur 429 (et sur 5xx ou coupure pour une lecture)
 * en suivant `Retry-After`, délai maximal par requête. Le jeton ne sort jamais de cet objet : ni message d'erreur, ni
 * adresse journalisée.
 */

// -- Imports bibliothèques --
import type { LookupFunction } from 'node:net'

// -- Imports internes --
import { AddressRefusal } from './address-policy.js'
import type { AddressPolicy } from './address-policy.js'
import { GitlabRequestError } from './gitlab-errors.js'
import type { GitlabFailure } from './gitlab-errors.js'
import { classifyHookRejection } from './hook-rejection.js'
import type { HookRejection } from './hook-rejection.js'
import { retryDelay } from '../../import/jira/jira-request.js'
import { guardedFetch } from '../../outbound/guarded-fetch.js'

const DEFAULT_REQUESTS_PER_SECOND = 10
const DEFAULT_TIMEOUT_MS = 15_000
const MAX_RETRIES = 3
/** Taille maximale d'une réponse lue : une réponse plus grosse n'est pas une réponse de GitLab que l'on attend. */
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024

export type GitlabRequesterOptions = {
  /** Adresse de l'instance : origine, avec le préfixe de chemin éventuel d'une installation en sous-dossier. */
  baseUrl: string
  token: string
  policy: AddressPolicy
  requestsPerSecond?: number
  timeoutMs?: number
  /** Seams de test : la résolution de noms, le transport, l'attente et l'horloge. */
  lookup?: LookupFunction
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export type GitlabQuery = Record<string, string | number | boolean | readonly string[]>

/** Ce que le corps d'une réponse en échec apprend : une famille ou, pour un webhook, la classe du refus. */
type Inspection = { failure?: GitlabFailure; hookRejection?: HookRejection }

/**
 * Famille de l'échec. GitLab répond 400 à la création d'une branche qui existe déjà : ce cas lit le corps, pour y
 * reconnaître la formule. La création d'un webhook refusée (400 ou 422) le lit pour classer le refus de l'adresse.
 * Dans les deux cas le texte n'est conservé nulle part.
 */
const inspect = async (
  response: Response | null,
  method: string,
  url: URL,
): Promise<Inspection> => {
  if (response === null) {
    return {}
  }
  const hookCreation = method === 'POST' && /\/hooks$/.test(url.pathname)
  if (response.status !== 400 && !(hookCreation && response.status === 422)) {
    await response.body?.cancel()

    return {}
  }
  const text = (await response.text().catch(() => '')).slice(0, 500)
  if (hookCreation) {
    return { hookRejection: classifyHookRejection(text) }
  }

  return /already exists/i.test(text) ? { failure: 'conflict' } : {}
}

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export class GitlabRequester {
  readonly origin: string
  private readonly apiRoot: string
  private readonly token: string
  private readonly policy: AddressPolicy
  private readonly gap: number
  private readonly timeoutMs: number
  private readonly fetchImpl: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private readonly now: () => number
  private nextSlot = 0

  constructor(options: GitlabRequesterOptions) {
    const base = new URL(options.baseUrl)
    this.origin = base.origin
    this.apiRoot = `${base.origin}${base.pathname.replace(/\/+$/, '')}/api/v4`
    this.token = options.token
    this.policy = options.policy
    this.gap = 1000 / (options.requestsPerSecond ?? DEFAULT_REQUESTS_PER_SECOND)
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.fetchImpl = options.fetchImpl ?? guardedFetch(options.policy, options.lookup)
    this.sleep = options.sleep ?? realSleep
    this.now = options.now ?? Date.now
  }

  /** Réponse JSON d'une requête ; `null` quand la réponse n'a pas de corps (204). */
  async json(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    options: { query?: GitlabQuery; body?: unknown } = {},
  ): Promise<unknown> {
    const url = this.resolve(path)
    for (const [name, value] of Object.entries(options.query ?? {})) {
      for (const item of typeof value === 'object' ? value : [String(value)]) {
        url.searchParams.append(name, item)
      }
    }
    const label = `${method} ${url.pathname}`
    if (this.policy.requireHttps && url.protocol !== 'https:') {
      throw new GitlabRequestError(0, label, 'unsafe')
    }
    const response = await this.send(method, url, label, options.body)
    const text = await this.readText(response, label)

    return text === '' ? null : this.parse(text, label)
  }

  private resolve(path: string): URL {
    const url = new URL(`${this.apiRoot}${path}`)
    if (url.origin !== this.origin) {
      throw new GitlabRequestError(0, `GET ${url.pathname}`, 'unsafe')
    }

    return url
  }

  private parse(text: string, label: string): unknown {
    try {
      return JSON.parse(text)
    } catch {
      throw new GitlabRequestError(502, label, 'rejected')
    }
  }

  private async readText(response: Response, label: string): Promise<string> {
    const length = Number(response.headers.get('content-length') ?? 0)
    const text = length > MAX_RESPONSE_BYTES ? null : await response.text()
    if (text === null || text.length > MAX_RESPONSE_BYTES) {
      throw new GitlabRequestError(502, label, 'rejected')
    }

    return text
  }

  /**
   * Une requête avec cadence, délai maximal et nouveaux essais. Une écriture n'est rejouée que sur 429 : GitLab ne l'a
   * alors pas traitée ; une lecture l'est aussi sur 5xx et coupure.
   */
  private async send(method: string, url: URL, label: string, body: unknown): Promise<Response> {
    for (let attempt = 0; ; attempt += 1) {
      await this.pace()
      let response: Response | null = null
      try {
        response = await this.fetchImpl(url, {
          method,
          redirect: 'manual',
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: {
            Accept: 'application/json',
            // Le jeton ne part qu'à l'origine de la connexion, dans l'en-tête que GitLab lit.
            'PRIVATE-TOKEN': this.token,
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        })
      } catch (error) {
        if (error instanceof AddressRefusal) {
          throw new GitlabRequestError(0, label, 'unsafe')
        }
        // Réseau coupé ou délai dépassé : traité comme une erreur de serveur.
      }
      if (response !== null && response.status >= 300 && response.status < 400) {
        await response.body?.cancel()
        throw new GitlabRequestError(response.status, label, 'unsafe')
      }
      if (response !== null && response.ok) {
        return response
      }
      const status = response?.status ?? 0
      const retryable = status === 429 || (method === 'GET' && (status === 0 || status >= 500))
      if (!retryable || attempt >= MAX_RETRIES) {
        const found = await inspect(response, method, url)
        throw new GitlabRequestError(status, label, found.failure, found.hookRejection)
      }
      const delay = retryDelay(response?.headers.get('retry-after') ?? null, attempt)
      await response?.body?.cancel()
      await this.sleep(delay)
    }
  }

  /** Espace les départs de requêtes d'au moins `gap` millisecondes. */
  private async pace(): Promise<void> {
    const now = this.now()
    const start = Math.max(now, this.nextSlot)
    this.nextSlot = start + this.gap
    if (start > now) {
      await this.sleep(start - now)
    }
  }
}
