import { createHash, createSign, generateKeyPairSync, randomBytes } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export const FAKE_CLIENT_ID = 'jalon-test-client'
export const FAKE_CLIENT_SECRET = 'jalon-test-secret'
const KEY_ID = 'fake-key-1'

/** Comportements défectueux que le faux fournisseur sait adopter à la demande. */
export type Fault =
  | 'issuer'
  | 'audience'
  | 'nonce'
  | 'expired'
  | 'signature'
  | 'unsigned'
  | 'email_unverified'
  | 'email_missing'
  | 'token_endpoint_error'
  | 'discovery_down'
  | 'auth_time_missing'
  | 'auth_time_stale'

export type FakeIdentity = {
  sub: string
  email: string
  name: string
  preferred_username: string
}

type IssuedCode = { nonce: string; challenge: string; identity: FakeIdentity; used: boolean }

const base64url = (value: Buffer | string): string => Buffer.from(value).toString('base64url')

const sign = (key: KeyObject, claims: Record<string, unknown>): string => {
  const head = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: KEY_ID }))
  const body = base64url(JSON.stringify(claims))
  const signature = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key)

  return `${head}.${body}.${base64url(signature)}`
}

const readBody = async (request: IncomingMessage): Promise<URLSearchParams> => {
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    chunks.push(chunk as Buffer)
  }

  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}

/**
 * Fournisseur OpenID Connect en mémoire : découverte, autorisation (simulée par `authorize`), jetons et
 * clés, avec un jeton d'identité signé par une clé générée. `fault` le fait mal se comporter.
 */
export class FakeOidcProvider {
  fault: Fault | null = null
  /** Vrai pour jouer un fournisseur qui n'accepte que l'en-tête Basic, décodé comme la norme le demande. */
  basicOnly = false
  identity: FakeIdentity = {
    sub: '1001',
    email: 'personne@example.test',
    name: 'Personne Test',
    preferred_username: 'personne',
  }
  /** Paramètres de la dernière page d'autorisation visitée (`prompt`, `max_age`...), pour les contrôles. */
  lastAuthorization: URLSearchParams = new URLSearchParams()
  /** Requêtes reçues sur le point de terminaison des jetons, pour les contrôles. */
  readonly tokenRequests: {
    authorization: string | undefined
    contentType: string | undefined
    form: URLSearchParams
  }[] = []

  private readonly signingKey: KeyObject
  private readonly publicJwk: object
  private readonly strangerKey: KeyObject
  private readonly codes = new Map<string, IssuedCode>()
  private server!: Server

  private constructor() {
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048 })
    this.signingKey = pair.privateKey
    this.publicJwk = {
      ...pair.publicKey.export({ format: 'jwk' }),
      kid: KEY_ID,
      use: 'sig',
      alg: 'RS256',
    }
    this.strangerKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
  }

  static async start(): Promise<FakeOidcProvider> {
    const provider = new FakeOidcProvider()
    provider.server = createServer((request, response) => {
      void provider.handle(request, response)
    })
    await new Promise<void>((resolve) => provider.server.listen(0, '127.0.0.1', resolve))

    return provider
  }

  get issuer(): string {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  stop(): Promise<void> {
    return new Promise((resolve) => {
      this.server.close(() => resolve())
      this.server.closeAllConnections()
    })
  }

  /**
   * Joue le navigateur sur la page d'autorisation : relève les paramètres de l'URL, délivre un code et
   * renvoie la chaîne de requête du retour.
   */
  authorize(authorizationUrl: string): string {
    const params = new URL(authorizationUrl).searchParams
    this.lastAuthorization = params
    const code = randomBytes(16).toString('hex')
    this.codes.set(code, {
      nonce: params.get('nonce') ?? '',
      challenge: params.get('code_challenge') ?? '',
      identity: this.identity,
      used: false,
    })

    return `code=${code}&state=${encodeURIComponent(params.get('state') ?? '')}`
  }

  private idToken(issued: IssuedCode): string {
    const now = Math.floor(Date.now() / 1000)
    const claims: Record<string, unknown> = {
      iss: this.fault === 'issuer' ? 'https://autre.example.test' : this.issuer,
      aud: this.fault === 'audience' ? 'autre-client' : FAKE_CLIENT_ID,
      sub: issued.identity.sub,
      iat: now,
      exp: this.fault === 'expired' ? now - 3600 : now + 300,
      nonce: this.fault === 'nonce' ? 'un-autre-nonce' : issued.nonce,
      email: issued.identity.email,
      email_verified: this.fault !== 'email_unverified',
      name: issued.identity.name,
      preferred_username: issued.identity.preferred_username,
    }
    if (this.fault === 'email_missing') {
      delete claims['email']
    }
    if (this.fault !== 'auth_time_missing') {
      claims['auth_time'] = this.fault === 'auth_time_stale' ? now - 3600 : now
    }

    if (this.fault === 'unsigned') {
      const head = base64url(JSON.stringify({ alg: 'none', typ: 'JWT' }))

      return `${head}.${base64url(JSON.stringify(claims))}.`
    }

    return sign(this.fault === 'signature' ? this.strangerKey : this.signingKey, claims)
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
    }
    const path = new URL(request.url ?? '/', this.issuer).pathname
    if (path === '/.well-known/openid-configuration') {
      return this.fault === 'discovery_down'
        ? json(503, { error: 'indisponible' })
        : json(200, {
            issuer: this.issuer,
            authorization_endpoint: `${this.issuer}/oauth/authorize`,
            token_endpoint: `${this.issuer}/oauth/token`,
            jwks_uri: `${this.issuer}/oauth/discovery/keys`,
            response_types_supported: ['code'],
            subject_types_supported: ['public'],
            id_token_signing_alg_values_supported: ['RS256'],
            token_endpoint_auth_methods_supported: this.basicOnly
              ? ['client_secret_basic']
              : ['client_secret_basic', 'client_secret_post'],
            code_challenge_methods_supported: ['S256'],
            scopes_supported: ['openid', 'profile', 'email'],
          })
    }
    if (path === '/oauth/discovery/keys') {
      return json(200, { keys: [this.publicJwk] })
    }
    if (path === '/oauth/token' && request.method === 'POST') {
      return this.token(request, json)
    }
    json(404, {})
  }

  private async token(
    request: IncomingMessage,
    json: (status: number, body: unknown) => void,
  ): Promise<void> {
    const form = await readBody(request)
    this.tokenRequests.push({
      authorization: request.headers.authorization,
      contentType: request.headers['content-type'],
      form,
    })
    // Un vrai fournisseur refuse un client qui ne s'authentifie pas, avant de regarder le code. Le secret arrive dans
    // le corps (client_secret_post) ou dans l'en-tête Basic. Comme GitLab, ce fournisseur compare l'en-tête Basic sans
    // le décoder : un secret à tiret encodé selon la norme n'y passe pas. `basicOnly` joue un fournisseur conforme, qui
    // n'accepte que l'en-tête et le décode.
    const authorization = request.headers.authorization ?? ''
    const basic = Buffer.from(authorization.replace(/^Basic /, ''), 'base64')
      .toString('utf8')
      .split(':')
      .map((part) => (this.basicOnly ? decodeURIComponent(part) : part))
    const [id, secret] =
      !this.basicOnly && form.has('client_secret')
        ? [form.get('client_id'), form.get('client_secret')]
        : authorization.startsWith('Basic ')
          ? basic
          : []
    if (id !== FAKE_CLIENT_ID || secret !== FAKE_CLIENT_SECRET) {
      return json(401, {
        error: 'invalid_client',
        error_description: 'Client authentication failed',
      })
    }
    if (!(request.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded')) {
      return json(400, { error: 'invalid_request' })
    }
    const issued = this.codes.get(form.get('code') ?? '')
    const verifier = form.get('code_verifier') ?? ''
    const pkceOk =
      issued !== undefined &&
      createHash('sha256').update(verifier).digest('base64url') === issued.challenge
    if (this.fault === 'token_endpoint_error' || issued === undefined || issued.used || !pkceOk) {
      return json(400, { error: 'invalid_grant' })
    }
    issued.used = true

    return json(200, {
      access_token: 'jeton-d-acces-du-faux-fournisseur',
      token_type: 'Bearer',
      expires_in: 300,
      id_token: this.idToken(issued),
    })
  }
}
