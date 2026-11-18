/*
 * Couche HTTP de l'import Jira : tout ce que le client envoie à Jira passe par ici. Lecture seule (GET), jamais une
 * adresse hors de l'origine du site, authentification de base, cadence plafonnée, nouvel essai espacé sur 429 et 5xx
 * (en suivant `Retry-After`) et délai maximal par requête. Le jeton ne sort jamais de cet objet : ni message d'erreur,
 * ni adresse journalisée.
 */

// -- Imports bibliothèques --
import { Buffer } from 'node:buffer'

// -- Imports internes --
import { JiraRequestError, JiraShapeError } from './jira-errors.js'

/** Requêtes par seconde, sauf demande contraire. */
export const DEFAULT_REQUESTS_PER_SECOND = 5

const DEFAULT_TIMEOUT_MS = 30_000
/** Délai d'un téléchargement de pièce jointe : le corps du fichier compte dans le délai. */
const CONTENT_TIMEOUT_MS = 5 * 60_000
const MAX_RETRIES = 5
const MAX_BACKOFF_MS = 60_000
const MAX_REDIRECTS = 5
const REDIRECTS = new Set([301, 302, 303, 307, 308])

export type JiraRequesterOptions = {
  /** Origine du site : schéma, hôte et port éventuel. */
  site: string
  email: string
  token: string
  requestsPerSecond?: number
  timeoutMs?: number
  /** Nom du service dans les messages d'erreur (Jira par défaut). */
  service?: string
  /** Seams de test : le transport, l'attente et l'horloge. */
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export type Query = Record<string, string | number | readonly string[]>

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Délai demandé par `Retry-After` (secondes) quand il est exploitable, sinon une attente exponentielle bornée. */
export const retryDelay = (header: string | null, attempt: number): number => {
  const seconds = header === null ? Number.NaN : Number(header)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_BACKOFF_MS)
  }

  return Math.min(1000 * 2 ** attempt, MAX_BACKOFF_MS)
}

export class JiraRequester {
  readonly origin: string
  private readonly authorization: string
  private readonly gap: number
  private readonly timeoutMs: number
  private readonly service: string
  private readonly fetchImpl: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private readonly now: () => number
  private nextSlot = 0

  constructor(options: JiraRequesterOptions) {
    this.origin = new URL(options.site).origin
    this.authorization = `Basic ${Buffer.from(`${options.email}:${options.token}`).toString('base64')}`
    this.gap = 1000 / (options.requestsPerSecond ?? DEFAULT_REQUESTS_PER_SECOND)
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.service = options.service ?? 'Jira'
    this.fetchImpl = options.fetchImpl ?? fetch
    this.sleep = options.sleep ?? realSleep
    this.now = options.now ?? Date.now
  }

  /** GET JSON d'un chemin du site ; `query` est encodé ici. */
  async getJson(path: string, query: Query = {}): Promise<unknown> {
    const url = this.resolve(path)
    for (const [name, value] of Object.entries(query)) {
      for (const item of typeof value === 'object' ? value : [String(value)]) {
        url.searchParams.append(name, item)
      }
    }
    const response = await this.send(url, `GET ${url.pathname}`)
    try {
      return await response.json()
    } catch {
      throw new JiraShapeError(`GET ${url.pathname}`, 'the response is not JSON')
    }
  }

  /**
   * GET du contenu d'une pièce jointe. Les redirections sont suivies (au plus cinq) vers une adresse HTTPS ou de
   * l'origine du site ; l'authentification ne part qu'à l'origine du site.
   */
  async getContent(address: string): Promise<Response> {
    let url = this.resolve(address)
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await this.send(url, `GET ${url.pathname}`, { redirect: true })
      if (!REDIRECTS.has(response.status)) {
        return response
      }
      const location = response.headers.get('location')
      await response.body?.cancel()
      const next = location === null ? null : new URL(location, url)
      if (next === null || (next.protocol !== 'https:' && next.origin !== this.origin)) {
        throw new JiraRequestError(
          response.status,
          `GET ${url.pathname}`,
          'unsafe redirect',
          this.service,
        )
      }
      url = next
    }

    throw new JiraRequestError(310, `GET ${url.pathname}`, 'too many redirects', this.service)
  }

  private resolve(path: string): URL {
    const url = new URL(path, this.origin)
    if (url.origin !== this.origin) {
      throw new JiraRequestError(
        0,
        `GET ${url.pathname}`,
        'address outside the site origin',
        this.service,
      )
    }

    return url
  }

  /** Une requête avec cadence, délai maximal et nouveaux essais ; `redirect` rend les 3xx au lieu de les suivre. */
  private async send(
    url: URL,
    label: string,
    options: { redirect?: boolean } = {},
  ): Promise<Response> {
    for (let attempt = 0; ; attempt += 1) {
      await this.pace()
      let response: Response | null = null
      try {
        response = await this.fetchImpl(url, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(
            options.redirect === true ? CONTENT_TIMEOUT_MS : this.timeoutMs,
          ),
          headers: {
            Accept: options.redirect === true ? '*/*' : 'application/json',
            // Le jeton ne part qu'à l'origine du site.
            ...(url.origin === this.origin ? { Authorization: this.authorization } : {}),
          },
        })
      } catch {
        // Réseau coupé ou délai dépassé : traité comme une erreur de serveur.
      }
      if (response !== null && response.status !== 429 && response.status < 500) {
        if (response.ok || (options.redirect === true && REDIRECTS.has(response.status))) {
          return response
        }
        throw new JiraRequestError(response.status, label, undefined, this.service)
      }
      if (attempt >= MAX_RETRIES) {
        throw new JiraRequestError(response?.status ?? 0, label, 'retries exhausted', this.service)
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
