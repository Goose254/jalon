// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { generateApiToken, lastFourOf } from './api-token.format.js'
import { ApiTokenRepo } from './api-token.repo.js'
import { AuditService } from '../../audit/audit.service.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflict } from '../../authz/conflict.js'
import { hashToken } from '../../crypto/token.js'
import { DelegationPolicy } from '../delegation-policy.js'
import type { CreateTokenBody } from '../service-account.schemas.js'
import { ServiceAccountService } from '../service-account.service.js'
import type { ApiTokenView, CreatedApiToken, TokenNarrowing } from '../service-account.types.js'

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

/** Échéance maximale d'un jeton : un an à partir de maintenant. */
const latestExpiry = (now: Date): Date => {
  const latest = new Date(now)
  latest.setFullYear(latest.getFullYear() + 1)

  return latest
}

/** Jetons d'un compte de service : création (la valeur n'est servie qu'une fois), liste, révocation. */
@Injectable()
export class ApiTokenService {
  constructor(
    private readonly accounts: ServiceAccountService,
    private readonly tokens: ApiTokenRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    private readonly delegation: DelegationPolicy,
  ) {}

  async list(accountId: string): Promise<ApiTokenView[]> {
    await this.accounts.get(accountId)

    return this.tokens.listOf(accountId)
  }

  async create(
    caller: AuthzCaller,
    accountId: string,
    body: CreateTokenBody,
    now: Date = new Date(),
  ): Promise<CreatedApiToken> {
    const account = await this.accounts.get(accountId)
    if (!account.active) {
      throw conflict('inactive_user')
    }
    const expiresAt = new Date(body.expiresAt)
    if (expiresAt.getTime() <= now.getTime() || expiresAt.getTime() > latestExpiry(now).getTime()) {
      throw invalid()
    }
    const narrowing = await this.narrowingOf(accountId, body)
    await this.delegation.assertCanDelegate(caller, accountId, narrowing)
    const token = generateApiToken()
    const created = await this.tokens.create({
      serviceAccountId: accountId,
      name: body.name,
      tokenHash: hashToken(token),
      lastFour: lastFourOf(token),
      expiresAt,
      narrowing,
      createdById: caller.userId,
    })
    await this.audit.record({
      actorId: caller.userId,
      action: 'api_token.create',
      targetType: 'service_account',
      targetId: accountId,
      data: {
        tokenId: created.id,
        name: body.name,
        expiresAt: expiresAt.toISOString(),
        narrowed: narrowing !== null,
      },
    })

    return { ...created, token }
  }

  /** Révoque aussitôt ; révoquer un jeton déjà révoqué ne change rien. */
  async revoke(caller: AuthzCaller, accountId: string, tokenId: string): Promise<void> {
    await this.accounts.get(accountId)
    const before = (await this.tokens.listOf(accountId)).find((token) => token.id === tokenId)
    const revoked = await this.tokens.revoke(accountId, tokenId)
    if (before === undefined || revoked === null) {
      throw new NotFoundException()
    }
    if (before.state !== 'revoked') {
      await this.audit.record({
        actorId: caller.userId,
        action: 'api_token.revoke',
        targetType: 'service_account',
        targetId: accountId,
        data: { tokenId, name: revoked.name },
      })
    }
  }

  /**
   * La restriction demandée, jugée contre ce que le compte détient : les projets et les espaces doivent être ceux
   * de ses accords, les clés des clés qu'il tient quelque part. Une restriction ne peut qu'enlever des droits.
   */
  private async narrowingOf(
    accountId: string,
    body: CreateTokenBody,
  ): Promise<TokenNarrowing | null> {
    if (
      body.permissions === undefined &&
      body.projects === undefined &&
      body.spaces === undefined
    ) {
      return null
    }
    const held = await this.authz.snapshotFor(accountId)
    const heldKeys = new Set<PermissionKey>()
    for (const keys of [...held.projects.values(), ...held.spaces.values()]) {
      keys.forEach((key) => heldKeys.add(key))
    }
    const within = (
      values: readonly string[] | undefined,
      known: ReadonlyMap<string, unknown>,
    ): boolean => values === undefined || values.every((id) => known.has(id))
    if (
      !within(body.projects, held.projects) ||
      !within(body.spaces, held.spaces) ||
      (body.permissions ?? []).some((key) => !heldKeys.has(key as PermissionKey))
    ) {
      throw invalid()
    }

    return {
      ...(body.permissions === undefined
        ? {}
        : { permissions: body.permissions as PermissionKey[] }),
      ...(body.projects === undefined ? {} : { projects: [...new Set(body.projects)] }),
      ...(body.spaces === undefined ? {} : { spaces: [...new Set(body.spaces)] }),
    }
  }
}
