// -- Imports bibliothèques --
import { constants, createPublicKey, verify } from 'node:crypto'
import type { JsonWebKey as NodeJwk, KeyObject } from 'node:crypto'

// -- Imports internes --
import { OIDC_METADATA_MS, OIDC_TIMEOUT_SECONDS } from './oidc.constants.js'

/** Délai minimal entre deux relectures des clés quand un jeton en cite une qu'on ne connaît pas. */
const REFRESH_COOLDOWN_MS = 60 * 1000

type Jwk = NodeJwk & { kid?: string; use?: string }

/** Algorithmes asymétriques acceptés ; `none` et les algorithmes à secret partagé n'y figurent jamais. */
const ALGORITHMS: Record<
  string,
  { kty: string; hash: string; options: (key: KeyObject) => Parameters<typeof verify>[2] }
> = {
  RS256: { kty: 'RSA', hash: 'sha256', options: (key) => key },
  PS256: {
    kty: 'RSA',
    hash: 'sha256',
    options: (key) => ({ key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 }),
  },
  ES256: { kty: 'EC', hash: 'sha256', options: (key) => ({ key, dsaEncoding: 'ieee-p1363' }) },
}

const decodeHeader = (token: string): { alg?: unknown; kid?: unknown } | null => {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(token.split('.')[0] ?? '', 'base64url').toString(),
    )

    return typeof parsed === 'object' && parsed !== null ? parsed : null
  } catch {
    return null
  }
}

/**
 * Clés de signature du fournisseur, lues à l'adresse annoncée par sa découverte et gardées pour une
 * durée bornée. Une clé inconnue d'un jeton déclenche une relecture, au plus une par minute, pour
 * suivre une rotation sans laisser un jeton forgé provoquer des appels en rafale.
 */
export class ProviderKeys {
  private keys: Jwk[] = []
  private fetchedAt = 0

  constructor(
    private readonly uri: URL,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  /** Vrai quand la signature du jeton compact est valide pour l'une des clés du fournisseur. */
  async verify(token: string): Promise<boolean> {
    const parts = token.split('.')
    const header = decodeHeader(token)
    const algorithm = typeof header?.alg === 'string' ? ALGORITHMS[header.alg] : undefined
    if (parts.length !== 3 || header === null || algorithm === undefined) {
      return false
    }
    const kid = typeof header.kid === 'string' ? header.kid : undefined
    const candidates = await this.candidates(kid, algorithm.kty)
    const data = Buffer.from(`${parts[0]}.${parts[1]}`)
    const signature = Buffer.from(parts[2] ?? '', 'base64url')

    return candidates.some((jwk) => {
      try {
        const key = createPublicKey({ key: jwk, format: 'jwk' })

        return verify(algorithm.hash, data, algorithm.options(key), signature)
      } catch {
        return false
      }
    })
  }

  private async candidates(kid: string | undefined, kty: string): Promise<Jwk[]> {
    const select = (): Jwk[] =>
      this.keys.filter(
        (jwk) =>
          jwk.kty === kty &&
          (jwk.use === undefined || jwk.use === 'sig') &&
          (kid === undefined || jwk.kid === kid),
      )
    const now = Date.now()
    const stale = now - this.fetchedAt >= OIDC_METADATA_MS
    if (stale || (select().length === 0 && now - this.fetchedAt >= REFRESH_COOLDOWN_MS)) {
      await this.refresh(now)
    }

    return select()
  }

  private async refresh(now: number): Promise<void> {
    const response = await this.fetcher(this.uri, {
      redirect: 'manual',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(OIDC_TIMEOUT_SECONDS * 1000),
    })
    const body: unknown = response.ok ? await response.json() : null
    const keys =
      typeof body === 'object' && body !== null && 'keys' in body && Array.isArray(body.keys)
        ? (body.keys as Jwk[])
        : null
    if (keys === null) {
      throw new TypeError('Clés du fournisseur illisibles')
    }
    this.keys = keys
    this.fetchedAt = now
  }
}
