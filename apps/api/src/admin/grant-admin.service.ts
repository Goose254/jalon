// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import type { PrincipalType } from '../authz/binding.types.js'
import { toBindingView } from '../authz/binding.view.js'
import type { BindingView } from '../authz/binding.view.js'
import { conflict } from '../authz/conflict.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { keysOfRole } from '../authz/role-keys.js'
import { RoleRepo } from '../authz/role.repo.js'

export type NewGrant = { principalType: PrincipalType; principalId: string; role: string }

const INSTANCE = { type: 'instance' } as const

/** Accords de rôles d'instance : qui tient quel rôle, directement ou par un groupe. */
@Injectable()
export class GrantAdminService {
  constructor(
    private readonly bindings: BindingRepo,
    private readonly roles: RoleRepo,
    private readonly policy: GrantPolicy,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<BindingView[]> {
    return (await this.bindings.listAt(INSTANCE, true)).map(toBindingView)
  }

  /** Accorde un rôle d'instance ; l'appelant doit tenir toutes les clés du rôle. */
  async add(caller: AuthzCaller, input: NewGrant): Promise<BindingView> {
    const role = await this.roles.findByRef(input.role)
    if (role === null || role.scope !== 'instance') {
      throw new BadRequestException('Requête invalide.')
    }
    await this.policy.assertCanGrant(caller, keysOfRole(role))
    const state = await this.bindings.principalState(input.principalType, input.principalId)
    if (state === 'unknown') {
      throw new BadRequestException('Requête invalide.')
    }
    if (state === 'inactive') {
      throw conflict('inactive_user')
    }
    const id = await this.bindings.create({
      principalType: input.principalType,
      principalId: input.principalId,
      roleId: role.id,
      scopeType: 'instance',
      scopeId: null,
      grantedById: caller.userId,
    })
    if (id === null) {
      throw conflict('already_granted')
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'grant.add',
      targetType: 'grant',
      targetId: id,
      data: { principalType: input.principalType, principalId: input.principalId, role: role.slug },
    })
    const row = await this.bindings.findAt(INSTANCE, id, true)
    if (row === null) {
      throw new NotFoundException()
    }

    return toBindingView(row)
  }

  /** Retire un accord d'instance ; le dernier administrateur de l'instance reste en place. */
  async remove(caller: AuthzCaller, bindingId: string): Promise<void> {
    const result = await this.bindings.remove(INSTANCE, bindingId)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'last_holder') {
      throw conflict('last_admin')
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'grant.remove',
      targetType: 'grant',
      targetId: bindingId,
      data: {
        principalType: result.binding.principalType,
        principalId: result.binding.principalId,
        role: result.binding.roleSlug,
      },
    })
  }
}
