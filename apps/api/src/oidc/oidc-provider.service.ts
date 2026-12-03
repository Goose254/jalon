// -- Imports bibliothèques --
import type { OidcTestResult } from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'
import * as client from 'openid-client'

// -- Imports internes --
import { OidcExchangeError, TIMEOUT_NAMES, oauthCodeOf, reasonOf } from './oidc-errors.js'
import {
  OIDC_AUTH_TIME_SKEW_SECONDS,
  OIDC_CALLBACK_PATH,
  OIDC_METADATA_MS,
  OIDC_REAUTH_MAX_AGE_SECONDS,
  OIDC_SCOPE,
  OIDC_TIMEOUT_SECONDS,
} from './oidc.constants.js'
import type { AuthorizationParams, OidcProfile } from './oidc.types.js'
import { ProviderKeys } from './provider-keys.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { hashToken } from '../crypto/token.js'
import { AddressRefusal, checkAddress } from '../outbound/address-policy.js'
import { guardedFetch } from '../outbound/guarded-fetch.js'
import { outboundPolicyOf } from '../outbound/outbound-policy.js'
import { SettingsService } from '../settings/settings.service.js'

type Discovered = { config: client.Configuration; keys: ProviderKeys }

/** Le fournisseur réglé : ses trois valeurs, et si elles viennent de l'environnement (digne de confiance) ou de l'interface. */
export type OidcSettings = {
  issuer: string
  clientId: string
  clientSecret: string
  source: 'environment' | 'database'
}

/** Plafond de lecture du document de découverte. */
const DISCOVERY_MAX_BYTES = 64 * 1024

/** Lit le corps de la réponse jusqu'au plafond ; au-delà, une `RangeError`. */
const readCapped = async (response: Response, max: number): Promise<string> => {
  const reader = response.body?.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (reader !== undefined) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    size += value.length
    if (size > max) {
      await reader.cancel()
      throw new RangeError('document trop grand')
    }
    chunks.push(value)
  }

  return Buffer.concat(chunks).toString('utf8')
}

const ENDPOINTS = ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const

/** Le document décrit bien cet émetteur et ne renvoie que vers son origine. */
const discoveryVerdict = (body: unknown, issuer: URL): OidcTestResult => {
  if (typeof body !== 'object' || body === null) {
    return 'invalid_document'
  }
  const document = body as Record<string, unknown>
  const urls: URL[] = []
  for (const name of ENDPOINTS) {
    const value = document[name]
    try {
      urls.push(new URL(typeof value === 'string' ? value : ''))
    } catch {
      return 'invalid_document'
    }
  }
  const announced = typeof document['issuer'] === 'string' ? document['issuer'] : ''
  if (announced.replace(/\/$/, '') !== issuer.href.replace(/\/$/, '')) {
    return 'invalid_document'
  }

  return urls.every((url) => url.origin === issuer.origin) ? 'ok' : 'origin_mismatch'
}

/** Nom d'utilisateur et nom affiché tronqués : ils finissent dans une ligne de la file des demandes. */
const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

/**
 * Client du fournisseur d'identité OpenID Connect, dont l'émetteur vient des réglages de l'instance (l'environnement
 * d'abord, puis l'interface). La découverte et les clés sont lues sur cet émetteur, en HTTPS (HTTP hors production
 * seulement), et gardées pour une durée bornée ; un réglage changé en fait relire. Un émetteur saisi dans l'interface
 * passe par la politique d'adresse des appels sortants, un émetteur de l'environnement est celui de l'opérateur. Les
 * jetons reçus ne sont ni conservés ni journalisés : seule l'identité lue dans le jeton d'identité sort d'ici.
 */
@Injectable()
export class OidcProviderService {
  private cached: { key: string; provider: Promise<Discovered>; expiresAt: number } | null = null

  constructor(
    @Inject(APP_CONFIG) private readonly env: Env,
    private readonly settings: SettingsService,
  ) {}

  /** Le fournisseur réglé, ou `null` quand la connexion par le fournisseur n'est pas configurée. */
  async current(): Promise<OidcSettings | null> {
    const issuer = await this.settings.value('oidc.issuer')
    const clientId = await this.settings.value('oidc.clientId')
    const clientSecret = await this.settings.secretValue('oidc.clientSecret')
    if (issuer === undefined || clientId === undefined || clientSecret === undefined) {
      return null
    }

    return {
      issuer,
      clientId,
      clientSecret,
      source: this.settings.isLocked('oidc.issuer') ? 'environment' : 'database',
    }
  }

  /** Vrai quand la connexion par le fournisseur est configurée. */
  async isEnabled(): Promise<boolean> {
    return (await this.current()) !== null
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
      // Avec `max_age`, le jeton d'identité doit porter `auth_time` (OpenID Connect Core, 3.1.2.1) : c'est ce que le retour contrôle.
      ...(params.reauthenticate === true
        ? { prompt: 'login', max_age: String(OIDC_REAUTH_MAX_AGE_SECONDS) }
        : {}),
    })
  }

  /**
   * Échange le code du retour contre les jetons et en tire l'identité vérifiée : signature, émetteur,
   * audience, échéance et nonce du jeton d'identité sont contrôlés par la bibliothèque. Avec `authenticatedAfter`
   * (millisecondes), l'authentification de la personne chez le fournisseur doit dater d'après cet instant : un jeton
   * sans `auth_time`, ou dont l'authentification est plus ancienne, est refusé.
   */
  async identify(
    query: URLSearchParams,
    expected: { state: string; nonce: string; codeVerifier: string; authenticatedAfter?: number },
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
      throw new OidcExchangeError(reasonOf(error), oauthCodeOf(error))
    }
    if (claims === undefined) {
      throw new OidcExchangeError('id_token_invalid')
    }

    const profile = this.profileOf(claims)
    if (expected.authenticatedAfter !== undefined) {
      this.requireFreshAuthentication(profile.authTime, expected.authenticatedAfter)
    }

    return profile
  }

  /** L'instant d'authentification est présent, ne vient pas du futur et date d'après le départ. */
  private requireFreshAuthentication(authTime: number | null, after: number): void {
    const skewMs = OIDC_AUTH_TIME_SKEW_SECONDS * 1000
    if (
      authTime === null ||
      authTime * 1000 < after - skewMs ||
      authTime * 1000 > Date.now() + skewMs
    ) {
      throw new OidcExchangeError('reauth_stale')
    }
  }

  /**
   * Essai d'un émetteur : lit son document de découverte, vérifie que l'émetteur annoncé est le bon et que les
   * adresses qu'il cite restent sur son origine. N'en rend que la classe du résultat, jamais le contenu. Un émetteur
   * de l'interface passe par la politique d'adresse ; celui de l'environnement est celui de l'opérateur.
   */
  async probe(issuer: string, trusted: boolean): Promise<OidcTestResult> {
    const policy = trusted
      ? { requireHttps: this.env.NODE_ENV === 'production', allowPrivateNetworks: true }
      : outboundPolicyOf(this.env)
    let url: URL
    try {
      url = checkAddress(issuer, policy)
    } catch (error) {
      return error instanceof AddressRefusal && error.code === 'https_required'
        ? 'https_required'
        : 'address_refused'
    }
    const document = new URL(`${url.href.replace(/\/$/, '')}/.well-known/openid-configuration`)
    let body: unknown
    try {
      const response = await guardedFetch(policy)(document, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(OIDC_TIMEOUT_SECONDS * 1000),
      })
      if (!response.ok) {
        return 'invalid_document'
      }
      body = JSON.parse(await readCapped(response, DISCOVERY_MAX_BYTES))
    } catch (error) {
      if (error instanceof AddressRefusal) {
        return 'address_refused'
      }
      if (error instanceof SyntaxError || error instanceof RangeError) {
        return 'invalid_document'
      }

      return error instanceof Error && TIMEOUT_NAMES.has(error.name) ? 'timeout' : 'unreachable'
    }

    return discoveryVerdict(body, url)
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
      authTime:
        typeof claims['auth_time'] === 'number' && Number.isFinite(claims['auth_time'])
          ? claims['auth_time']
          : null,
    }
  }

  private redirectUri(): URL {
    return new URL(OIDC_CALLBACK_PATH, this.env.APP_ORIGIN)
  }

  /** Découverte et clés mises en cache pour une durée bornée, par réglage ; un échec n'est jamais gardé. */
  private async discovered(): Promise<Discovered> {
    const settings = await this.current()
    if (settings === null) {
      throw new OidcExchangeError('provider_unavailable')
    }
    const key = [settings.issuer, settings.clientId, hashToken(settings.clientSecret)].join('|')
    const now = Date.now()
    if (this.cached === null || this.cached.key !== key || this.cached.expiresAt <= now) {
      const provider = this.discover(settings)
      this.cached = { key, provider, expiresAt: now + OIDC_METADATA_MS }
      provider.catch(() => {
        if (this.cached?.provider === provider) {
          this.cached = null
        }
      })
    }

    return this.cached.provider
  }

  private async discover(settings: OidcSettings): Promise<Discovered> {
    const { NODE_ENV } = this.env
    const guarded =
      settings.source === 'database' ? guardedFetch(outboundPolicyOf(this.env)) : undefined
    try {
      if (guarded !== undefined) {
        checkAddress(settings.issuer, outboundPolicyOf(this.env))
      }
      // Le secret part dans le corps de la demande : dans l'en-tête Basic, la bibliothèque l'encode en formulaire comme
      // le veut la norme, et des fournisseurs (GitLab) le comparent sans le décoder, donc refusent un secret qui
      // contient un tiret. Seul un fournisseur qui n'annonce que l'en-tête Basic le reçoit ainsi.
      const discoveredConfig = await client.discovery(
        new URL(settings.issuer),
        settings.clientId,
        undefined,
        client.ClientSecretPost(settings.clientSecret),
        {
          timeout: OIDC_TIMEOUT_SECONDS,
          ...(guarded === undefined ? {} : { [client.customFetch]: guarded }),
          // Le HTTP en clair n'existe qu'en développement et en test : la production exige https (voir env.ts).
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- marqué déprécié pour décourager l'usage, voulu ici hors production
          execute: NODE_ENV === 'production' ? [] : [client.allowInsecureRequests],
        },
      )
      const methods = discoveredConfig.serverMetadata().token_endpoint_auth_methods_supported
      const basicOnly =
        Array.isArray(methods) &&
        methods.includes('client_secret_basic') &&
        !methods.includes('client_secret_post')
      const config = basicOnly
        ? new client.Configuration(
            discoveredConfig.serverMetadata(),
            settings.clientId,
            undefined,
            client.ClientSecretBasic(settings.clientSecret),
          )
        : discoveredConfig
      if (basicOnly) {
        config.timeout = OIDC_TIMEOUT_SECONDS
        if (NODE_ENV !== 'production') {
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- voulu hors production, comme à la découverte
          client.allowInsecureRequests(config)
        }
      }
      const { token_endpoint: token, jwks_uri: jwks } = config.serverMetadata()
      if (guarded !== undefined) {
        config[client.customFetch] = guarded
      }
      // Tous les appels restent sur l'origine de l'émetteur configuré, quoi que dise le document de découverte.
      const origin = new URL(settings.issuer).origin
      if (token === undefined || jwks === undefined) {
        throw new Error('Découverte incomplète')
      }
      if (new URL(token).origin !== origin || new URL(jwks).origin !== origin) {
        throw new Error("Point de terminaison hors de l'émetteur")
      }

      return { config, keys: new ProviderKeys(new URL(jwks), guarded) }
    } catch {
      throw new OidcExchangeError('provider_unavailable')
    }
  }
}

export { OidcExchangeError } from './oidc-errors.js'
