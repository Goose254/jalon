// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'
import * as client from 'openid-client'

// -- Imports internes --
import {
  OIDC_CALLBACK_PATH,
  OIDC_METADATA_MS,
  OIDC_SCOPE,
  OIDC_TIMEOUT_SECONDS,
} from './oidc.constants.js'
import type { AuthorizationParams, OidcFailureReason, OidcProfile } from './oidc.types.js'
import { ProviderKeys } from './provider-keys.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

type Discovered = { config: client.Configuration; keys: ProviderKeys }

/** Échec de l'échange avec le fournisseur ; le motif ne sert qu'au journal d'audit. */
export class OidcExchangeError extends Error {
  constructor(readonly reason: OidcFailureReason) {
    super(reason)
    this.name = 'OidcExchangeError'
  }
}

const PROTOCOL_ERROR_CODES = new Set([
  'OAUTH_RESPONSE_IS_NOT_JSON',
  'OAUTH_RESPONSE_IS_NOT_CONFORM',
  'OAUTH_PARSE_ERROR',
  'OAUTH_INVALID_RESPONSE',
])

const TIMEOUT_NAMES = new Set(['AbortError', 'TimeoutError'])

const reasonOf = (error: unknown): OidcFailureReason => {
  if (error instanceof client.AuthorizationResponseError) {
    return 'provider_error'
  }
  if (
    error instanceof client.ResponseBodyError ||
    error instanceof client.WWWAuthenticateChallengeError
  ) {
    return 'token_error'
  }
  if (error instanceof client.ClientError) {
    return error.code !== undefined && PROTOCOL_ERROR_CODES.has(error.code)
      ? 'token_error'
      : 'id_token_invalid'
  }
  // Une panne réseau ou un dépassement de délai : le fournisseur n'a pas répondu.
  if (error instanceof OidcExchangeError) {
    return error.reason
  }
  if (error instanceof TypeError || (error instanceof Error && TIMEOUT_NAMES.has(error.name))) {
    return 'provider_unavailable'
  }

  return 'id_token_invalid'
}

/** Nom d'utilisateur et nom affiché tronqués : ils finissent dans une ligne de la file des demandes. */
const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

/**
 * Client du fournisseur d'identité OpenID Connect, dont l'émetteur vient de la configuration seule.
 * La découverte et les clés sont lues sur cet émetteur, en HTTPS (HTTP hors production seulement), et
 * gardées pour une durée bornée. Les jetons reçus ne sont ni conservés ni journalisés : seule l'identité
 * lue dans le jeton d'identité sort d'ici.
 */
@Injectable()
export class OidcProviderService {
  private cached: { provider: Promise<Discovered>; expiresAt: number } | null = null

  constructor(@Inject(APP_CONFIG) private readonly env: Env) {}

  /** Vrai quand la connexion par le fournisseur est configurée. */
  get enabled(): boolean {
    return this.env.OIDC_ISSUER !== undefined
  }

  /** URL de la page d'autorisation du fournisseur pour cette transaction. */
  async authorizationUrl(params: AuthorizationParams): Promise<URL> {
    const { config } = await this.discovered()

    return client.buildAuthorizationUrl(config, {
      redirect_uri: this.redirectUri().href,
      scope: OIDC_SCOPE,
      state: params.state,
      nonce: params.nonce,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
    })
  }

  /**
   * Échange le code du retour contre les jetons et en tire l'identité vérifiée : signature, émetteur,
   * audience, échéance et nonce du jeton d'identité sont contrôlés par la bibliothèque.
   */
  async identify(
    query: URLSearchParams,
    expected: { state: string; nonce: string; codeVerifier: string },
  ): Promise<OidcProfile> {
    let claims: client.IDToken | undefined
    try {
      const { config, keys } = await this.discovered()
      const callbackUrl = this.redirectUri()
      callbackUrl.search = query.toString()
      const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
        expectedState: expected.state,
        expectedNonce: expected.nonce,
        pkceCodeVerifier: expected.codeVerifier,
        idTokenExpected: true,
      })
      // La bibliothèque ne contrôle pas la signature d'un jeton reçu du point de terminaison des jetons : on s'en charge.
      if (tokens.id_token === undefined || !(await keys.verify(tokens.id_token))) {
        throw new OidcExchangeError('id_token_invalid')
      }
      claims = tokens.claims()
    } catch (error) {
      throw new OidcExchangeError(reasonOf(error))
    }
    if (claims === undefined) {
      throw new OidcExchangeError('id_token_invalid')
    }

    return this.profileOf(claims)
  }

  private profileOf(claims: client.IDToken): OidcProfile {
    const email = text(claims['email'], 254).toLowerCase()
    if (email === '') {
      throw new OidcExchangeError('email_missing')
    }
    // Une adresse que le fournisseur ne garantit pas ne prouve rien : elle ne sert jamais à rattacher un compte.
    if (claims['email_verified'] !== true) {
      throw new OidcExchangeError('email_unverified')
    }
    const username = text(claims['preferred_username'], 200) || text(claims['nickname'], 200)

    return {
      subject: claims.sub,
      email,
      name: text(claims['name'], 200) || email.split('@')[0] || email,
      username: username || email.split('@')[0] || email,
    }
  }

  private redirectUri(): URL {
    return new URL(OIDC_CALLBACK_PATH, this.env.APP_ORIGIN)
  }

  /** Découverte et clés mises en cache pour une durée bornée ; un échec n'est jamais gardé. */
  private discovered(): Promise<Discovered> {
    const now = Date.now()
    if (this.cached === null || this.cached.expiresAt <= now) {
      const provider = this.discover()
      this.cached = { provider, expiresAt: now + OIDC_METADATA_MS }
      provider.catch(() => {
        if (this.cached?.provider === provider) {
          this.cached = null
        }
      })
    }

    return this.cached.provider
  }

  private async discover(): Promise<Discovered> {
    const { OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, NODE_ENV } = this.env
    if (OIDC_ISSUER === undefined || OIDC_CLIENT_ID === undefined) {
      throw new OidcExchangeError('provider_unavailable')
    }
    try {
      const config = await client.discovery(
        new URL(OIDC_ISSUER),
        OIDC_CLIENT_ID,
        undefined,
        client.ClientSecretBasic(OIDC_CLIENT_SECRET),
        {
          timeout: OIDC_TIMEOUT_SECONDS,
          // Le HTTP en clair n'existe qu'en développement et en test : la production exige https (voir env.ts).
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- marqué déprécié pour décourager l'usage, voulu ici hors production
          execute: NODE_ENV === 'production' ? [] : [client.allowInsecureRequests],
        },
      )
      const { token_endpoint: token, jwks_uri: jwks } = config.serverMetadata()
      // Tous les appels restent sur l'origine de l'émetteur configuré, quoi que dise le document de découverte.
      const origin = new URL(OIDC_ISSUER).origin
      if (token === undefined || jwks === undefined) {
        throw new Error('Découverte incomplète')
      }
      if (new URL(token).origin !== origin || new URL(jwks).origin !== origin) {
        throw new Error("Point de terminaison hors de l'émetteur")
      }

      return { config, keys: new ProviderKeys(new URL(jwks)) }
    } catch {
      throw new OidcExchangeError('provider_unavailable')
    }
  }
}
