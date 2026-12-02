// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { AuthorizationStore } from './authorization-store.js'
import { ConnectionRepo, isLive } from './connection.repo.js'
import type { ConnectionState, IssuedHashes } from './connection.repo.js'
import { ConnectionService } from './connection.service.js'
import { OAuthClientRepo } from './oauth-client.repo.js'
import type { OAuthErrorCode } from './oauth-errors.js'
import { ACCESS_TOKEN, REFRESH_TOKEN } from './oauth-token.format.js'
import { mcpResourceOf } from './oauth-urls.js'
import {
  ACCESS_TOKEN_TTL_S,
  REFRESH_RETRY_WINDOW_S,
  SCOPE_READ,
  SCOPE_WRITE,
} from './oauth.constants.js'
import type { ConnectionAccess } from './oauth.types.js'
import { RefreshRetryStore } from './refresh-retry.store.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { hashToken, safeEqual } from '../crypto/token.js'
import { UserRepo } from '../identity/user.repo.js'

/** Une réponse du point d'entrée des jetons : les jetons délivrés, ou une erreur OAuth. */
export type TokenOutcome =
  | { ok: true; body: Record<string, string | number> }
  | { ok: false; status: number; error: OAuthErrorCode }

/** Paramètres du formulaire, chacun une chaîne unique ; un paramètre répété ou structuré vaut une faute. */
export type TokenForm = Record<string, string | undefined>

const fail = (error: OAuthErrorCode, status = 400): TokenOutcome => ({ ok: false, status, error })

/** Vérificateur PKCE : 43 à 128 caractères non réservés (RFC 7636, section 4.1). */
const VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/

const s256 = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url')

const scopeOf = (access: ConnectionAccess): string =>
  access === 'write' ? `${SCOPE_READ} ${SCOPE_WRITE}` : SCOPE_READ

type IssuedTokens = { access: string; refresh: string | null }

/**
 * Le point d'entrée des jetons, pour des clients publics : le code d'autorisation (avec son vérificateur PKCE) et le
 * jeton de rafraîchissement, rien d'autre. Un code rejoué révoque la connexion qu'il a ouverte. Un jeton de
 * rafraîchissement présenté deux fois révoque toute la connexion, sauf la reprise d'un échange tout juste fait : le
 * même client qui présente de nouveau, dans le délai, le jeton qu'il vient d'échanger reçoit la même paire, tant
 * qu'elle n'a pas servi à son tour. Une connexion échue ou révoquée ne délivre plus rien.
 */
@Injectable()
export class TokenService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly store: AuthorizationStore,
    private readonly clients: OAuthClientRepo,
    private readonly connections: ConnectionRepo,
    private readonly revocations: ConnectionService,
    private readonly users: UserRepo,
    private readonly retries: RefreshRetryStore,
  ) {}

  async exchange(form: TokenForm, now: Date = new Date()): Promise<TokenOutcome> {
    switch (form['grant_type']) {
      case 'authorization_code':
        return this.fromCode(form, now)
      case 'refresh_token':
        return this.fromRefresh(form, now)
      case undefined:
        return fail('invalid_request')
      default:
        return fail('unsupported_grant_type')
    }
  }

  private async fromCode(form: TokenForm, now: Date): Promise<TokenOutcome> {
    const { code, code_verifier: verifier, client_id: clientId } = form
    if (code === undefined || verifier === undefined || clientId === undefined) {
      return fail('invalid_request')
    }
    if (!this.resourceAccepted(form['resource'])) {
      return fail('invalid_target')
    }
    const grant = await this.store.takeCode(code)
    if (grant === null) {
      const replayed = await this.store.connectionOfUsedCode(code)
      if (replayed !== null) {
        await this.revocations.revokeById(replayed, { actorId: null, reason: 'code_replay' })
      }

      return fail('invalid_grant')
    }
    if (
      grant.clientId !== clientId ||
      (form['redirect_uri'] !== undefined && form['redirect_uri'] !== grant.redirectUri) ||
      !VERIFIER_PATTERN.test(verifier) ||
      !safeEqual(s256(verifier), grant.codeChallenge) ||
      grant.resource !== mcpResourceOf(this.config)
    ) {
      return fail('invalid_grant')
    }
    const client = await this.clients.findByClientId(clientId)
    const person = await this.users.findById(grant.userId)
    if (client === null || client.id !== grant.clientDbId) {
      return fail('invalid_client', 401)
    }
    if (person === null || person.status !== 'active') {
      return fail('invalid_grant')
    }
    const expiresAt = new Date(
      now.getTime() + this.config.MCP_PERSONAL_CONNECTION_DAYS * 86_400_000,
    )
    const { tokens, hashes } = this.newTokens(now, client.refreshAllowed)
    const connectionId = await this.connections.open(
      {
        userId: grant.userId,
        clientDbId: client.id,
        access: grant.access,
        limits: grant.limits,
        resource: grant.resource,
        expiresAt,
      },
      hashes,
    )
    await this.store.rememberUsedCode(code, connectionId)
    await this.clients.touch(client.id, now)

    return this.issued(tokens, grant.access)
  }

  private async fromRefresh(form: TokenForm, now: Date): Promise<TokenOutcome> {
    const { refresh_token: refresh, client_id: clientId } = form
    if (refresh === undefined || clientId === undefined) {
      return fail('invalid_request')
    }
    if (!this.resourceAccepted(form['resource'])) {
      return fail('invalid_target')
    }
    if (!REFRESH_TOKEN.matches(refresh)) {
      return fail('invalid_grant')
    }
    const hash = hashToken(refresh)
    const found = await this.connections.findToken(hash, 'refresh')
    if (found === null || !safeEqual(found.tokenHash, hash)) {
      return fail('invalid_grant')
    }
    const connection = found.connection
    if (connection.clientId !== clientId) {
      return fail('invalid_grant')
    }
    if (!isLive(connection, now) || connection.resource !== mcpResourceOf(this.config)) {
      return fail('invalid_grant')
    }
    const { tokens, hashes } = this.newTokens(now, true)
    const rotated =
      found.usedAt === null &&
      (await this.connections.rotate(found.id, connection.id, connection.expiresAt, hashes))
    if (!rotated) {
      const retried = await this.retried(refresh, connection, now)
      if (retried !== null) {
        return retried
      }
      await this.revocations.revokeById(connection.id, { actorId: null, reason: 'refresh_reuse' })

      return fail('invalid_grant')
    }
    await this.retries.remember(refresh, {
      clientId: connection.clientId,
      connectionId: connection.id,
      access: tokens.access,
      refresh: tokens.refresh ?? '',
      issuedAt: now.getTime(),
    })
    await this.clients.touch(connection.clientDbId, now)

    return this.issued(tokens, connection.access)
  }

  /**
   * La reprise d'un échange : la paire que ce jeton a déjà obtenue, si l'échange date de moins du délai, que la paire
   * appartient à la même connexion et au même client, que son jeton de rafraîchissement n'a pas encore servi et que son
   * jeton d'accès vit encore. Aucune nouvelle paire n'est délivrée.
   */
  private async retried(
    refresh: string,
    connection: ConnectionState,
    now: Date,
  ): Promise<TokenOutcome | null> {
    const record = await this.retries.recall(refresh)
    const elapsedMs = record === null ? Infinity : now.getTime() - record.issuedAt
    if (
      record === null ||
      elapsedMs < 0 ||
      elapsedMs > REFRESH_RETRY_WINDOW_S * 1000 ||
      record.clientId !== connection.clientId ||
      record.connectionId !== connection.id
    ) {
      return null
    }
    const [next, access] = await Promise.all([
      this.connections.findToken(hashToken(record.refresh), 'refresh'),
      this.connections.findToken(hashToken(record.access), 'access'),
    ])
    if (
      next === null ||
      next.usedAt !== null ||
      next.connection.id !== connection.id ||
      access === null ||
      access.connection.id !== connection.id ||
      access.expiresAt.getTime() <= now.getTime()
    ) {
      return null
    }

    return this.issued(
      { access: record.access, refresh: record.refresh },
      connection.access,
      Math.floor((access.expiresAt.getTime() - now.getTime()) / 1000),
    )
  }

  /** La ressource du formulaire : exigée, et égale à l'adresse du serveur MCP de l'instance. */
  private resourceAccepted(resource: string | undefined): boolean {
    return resource === mcpResourceOf(this.config)
  }

  private newTokens(
    now: Date,
    withRefresh: boolean,
  ): { tokens: IssuedTokens; hashes: IssuedHashes } {
    const access = ACCESS_TOKEN.generate()
    const refresh = withRefresh ? REFRESH_TOKEN.generate() : null

    return {
      tokens: { access, refresh },
      hashes: {
        accessHash: hashToken(access),
        accessExpiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_S * 1000),
        refreshHash: refresh === null ? null : hashToken(refresh),
      },
    }
  }

  private issued(
    tokens: IssuedTokens,
    access: ConnectionAccess,
    expiresIn: number = ACCESS_TOKEN_TTL_S,
  ): TokenOutcome {
    return {
      ok: true,
      body: {
        access_token: tokens.access,
        token_type: 'Bearer',
        expires_in: expiresIn,
        scope: scopeOf(access),
        ...(tokens.refresh === null ? {} : { refresh_token: tokens.refresh }),
      },
    }
  }
}
