// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { DelegationPolicy } from './delegation-policy.js'
import { ServiceAccountRepo } from './service-account.repo.js'
import type { ServiceAccountDetail, ServiceAccountView } from './service-account.types.js'
import { ApiTokenRepo } from './tokens/api-token.repo.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/** Cycle de vie des comptes de service : création, nom, état, suppression. Chaque changement est audité. */
@Injectable()
export class ServiceAccountService {
  constructor(
    private readonly accounts: ServiceAccountRepo,
    private readonly tokens: ApiTokenRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    private readonly delegation: DelegationPolicy,
  ) {}

  list(): Promise<ServiceAccountView[]> {
    return this.accounts.list()
  }

  /** Le compte, ou une 404 : un identifiant inconnu et celui d'une personne sont indiscernables. */
  async get(id: string): Promise<ServiceAccountView> {
    const account = await this.accounts.find(id)
    if (account === null) {
      throw new NotFoundException()
    }

    return account
  }

  /** Le compte avec les clés de projet et d'espace que ses accords lui donnent : celles qu'un jeton peut restreindre. */
  async detail(id: string): Promise<ServiceAccountDetail> {
    const account = await this.get(id)
    const held = await this.authz.snapshotFor(id)
    const keys = new Set<PermissionKey>()
    for (const byResource of [held.projects, held.spaces]) {
      for (const resourceKeys of byResource.values()) {
        resourceKeys.forEach((key) => keys.add(key))
      }
    }

    return { ...account, effectiveKeys: [...keys].sort() }
  }

  async create(
    caller: AuthzCaller,
    input: { name: string; description?: string | undefined },
  ): Promise<ServiceAccountView> {
    const id = await this.accounts.create({
      name: input.name,
      description: input.description ?? '',
      createdById: caller.userId,
    })
    await this.record(caller, 'service_account.create', id, { name: input.name })

    return this.get(id)
  }

  async update(
    caller: AuthzCaller,
    id: string,
    change: { name?: string | undefined; description?: string | undefined },
  ): Promise<ServiceAccountView> {
    const before = await this.get(id)
    await this.accounts.update(id, {
      ...(change.name === undefined ? {} : { name: change.name }),
      ...(change.description === undefined ? {} : { description: change.description }),
    })
    await this.record(caller, 'service_account.update', id, {
      fields: Object.keys(change).filter(
        (field) => change[field as keyof typeof change] !== undefined,
      ),
      ...(change.name === undefined ? {} : { from: before.name, to: change.name }),
    })

    return this.get(id)
  }

  /** Désactive : ses jetons cessent de servir aussitôt et il ne détient plus rien ; ses accords et ses jetons restent. */
  async deactivate(caller: AuthzCaller, id: string): Promise<ServiceAccountView> {
    return this.setActive(caller, id, false)
  }

  async reactivate(caller: AuthzCaller, id: string): Promise<ServiceAccountView> {
    await this.get(id)
    await this.delegation.assertCanDelegate(caller, id)

    return this.setActive(caller, id, true)
  }

  /** Supprime le compte ; refusé tant qu'il a des jetons actifs, sauf `force`, qui les révoque d'abord. */
  async delete(caller: AuthzCaller, id: string, force: boolean): Promise<void> {
    const account = await this.get(id)
    if (account.activeTokenCount > 0 && !force) {
      throw conflict('tokens_active')
    }
    const revoked = await this.tokens.revokeAllOf(id)
    await this.accounts.delete(id)
    await this.authz.accountChanged(id)
    await this.record(caller, 'service_account.delete', id, {
      name: account.name,
      tokensRevoked: revoked,
    })
  }

  private async setActive(
    caller: AuthzCaller,
    id: string,
    active: boolean,
  ): Promise<ServiceAccountView> {
    await this.get(id)
    if (await this.accounts.setActive(id, active)) {
      await this.authz.accountChanged(id)
      await this.record(
        caller,
        active ? 'service_account.reactivate' : 'service_account.deactivate',
        id,
        {},
      )
    }

    return this.get(id)
  }

  private record(
    caller: AuthzCaller,
    action: string,
    id: string,
    data: Record<string, string | number | string[]>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'service_account',
      targetId: id,
      data,
    })
  }
}
