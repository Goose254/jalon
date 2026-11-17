// -- Imports bibliothèques --
import { randomBytes } from 'node:crypto'

import { PERMISSION_KEYS, checkRoleKeys, scopesOf } from '@jalon/shared'
import type { PermissionKey, PermissionScope, RoleScope } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { keysOfRole } from '../authz/role-keys.js'
import { RoleRepo } from '../authz/role.repo.js'
import type { RoleRecord, RoleWithUsage } from '../authz/role.repo.js'

export type RoleView = {
  id: string
  slug: string
  name: string
  scope: RoleScope
  isSystem: boolean
  keys: PermissionKey[]
  grantCount: number
}

export type NewRole = {
  name: string
  scope?: RoleScope
  keys?: readonly string[]
  copyFrom?: string
}

export type PermissionArea = {
  area: string
  keys: { key: PermissionKey; scopes: readonly PermissionScope[] }[]
}

const toView = (role: RoleWithUsage): RoleView => ({
  id: role.id,
  slug: role.slug,
  name: role.name,
  scope: role.scope,
  isSystem: role.isSystem,
  keys: keysOfRole(role),
  grantCount: role.grantCount,
})

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

/** Rôles : catalogue, création (éventuellement par copie), édition des rôles personnalisés et suppression. */
@Injectable()
export class RoleAdminService {
  constructor(
    private readonly roles: RoleRepo,
    private readonly policy: GrantPolicy,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<RoleView[]> {
    return (await this.roles.listWithUsage()).map(toView)
  }

  /** Le catalogue des clés par domaine (le préfixe avant le premier point), avec les portées de chacune. */
  catalogue(): PermissionArea[] {
    const areas = new Map<string, PermissionArea>()
    for (const key of PERMISSION_KEYS) {
      const name = key.slice(0, key.indexOf('.'))
      const area = areas.get(name) ?? { area: name, keys: [] }
      area.keys.push({ key, scopes: scopesOf(key) })
      areas.set(name, area)
    }

    return [...areas.values()]
  }

  /** Crée un rôle personnalisé ; une copie reprend la portée et, sans clés données, les clés de la source. */
  async create(caller: AuthzCaller, input: NewRole): Promise<RoleView> {
    const source = input.copyFrom === undefined ? null : await this.roles.findByRef(input.copyFrom)
    if (input.copyFrom !== undefined && source === null) {
      throw invalid()
    }
    const scope = source?.scope ?? input.scope
    const wanted = input.keys ?? (source === null ? undefined : keysOfRole(source))
    if (
      scope === undefined ||
      wanted === undefined ||
      (source !== null && input.scope !== undefined && input.scope !== scope)
    ) {
      throw invalid()
    }
    const { valid, rejected } = checkRoleKeys(scope, wanted)
    if (rejected.length > 0) {
      throw invalid()
    }
    await this.policy.assertCanDefine(caller, scope, valid)
    const role = await this.roles.createCustom({
      slug: `custom-${randomBytes(6).toString('hex')}`,
      name: input.name,
      scope,
      keys: valid,
    })
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'role.create',
      targetType: 'role',
      targetId: role.id,
      data: { name: role.name, scope, keys: valid },
    })

    return { ...role, isSystem: false, keys: valid, grantCount: 0 }
  }

  /** Renomme un rôle personnalisé ou change ses clés ; chaque clé ajoutée doit être tenue par l'appelant. */
  async update(
    caller: AuthzCaller,
    id: string,
    change: { name?: string; keys?: readonly string[] },
  ): Promise<RoleView> {
    const role = await this.require(id)
    const before = keysOfRole(role)
    let after = before
    if (change.keys !== undefined) {
      const { valid, rejected } = checkRoleKeys(role.scope, change.keys)
      if (rejected.length > 0) {
        throw invalid()
      }
      after = valid
      await this.policy.assertCanDefine(
        caller,
        role.scope,
        valid.filter((key) => !before.includes(key)),
      )
    }
    const updated = await this.roles.updateCustom(id, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'role.update',
      targetType: 'role',
      targetId: id,
      data: {
        nameBefore: role.name,
        nameAfter: updated.name,
        keysBefore: before,
        keysAfter: after,
      },
    })

    return this.view(id)
  }

  /** Supprime un rôle personnalisé inutilisé ; un rôle système, ou encore accordé, est refusé. */
  async delete(caller: AuthzCaller, id: string): Promise<void> {
    const role = await this.require(id)
    const result = await this.roles.deleteCustom(id)
    if (result === 'in_use') {
      throw conflict('role_in_use')
    }
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'role.delete',
      targetType: 'role',
      targetId: id,
      data: { name: role.name, scope: role.scope },
    })
  }

  /** Le rôle, ou 404 ; un rôle système est refusé (409) pour toute écriture. */
  private async require(id: string): Promise<RoleRecord> {
    const role = await this.roles.findById(id)
    if (role === null) {
      throw new NotFoundException()
    }
    if (role.isSystem) {
      throw conflict('system_role')
    }

    return role
  }

  private async view(id: string): Promise<RoleView> {
    const role = (await this.roles.listWithUsage()).find((candidate) => candidate.id === id)
    if (role === undefined) {
      throw new NotFoundException()
    }

    return toView(role)
  }
}
