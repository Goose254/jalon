// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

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
import type { RoleRecord } from '../authz/role.repo.js'

export type NewMember = { principalType: PrincipalType; principalId: string; role: string }

export type GrantableRole = {
  id: string
  slug: string
  name: string
  isSystem: boolean
  keys: PermissionKey[]
  /** Faux quand le rôle porte une clé que l'appelant n'a pas sur ce projet : il ne peut pas l'accorder. */
  grantable: boolean
}

/** Membres d'un projet : accords de comptes et de groupes, sans jamais accorder plus que l'appelant ne tient. */
@Injectable()
export class ProjectMemberService {
  constructor(
    private readonly bindings: BindingRepo,
    private readonly roles: RoleRepo,
    private readonly policy: GrantPolicy,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async list(projectId: string): Promise<BindingView[]> {
    const rows = await this.bindings.listAt({ type: 'project', id: projectId }, false)

    return rows.map(toBindingView)
  }

  /**
   * Rôles de projet, système et personnalisés, avec ce que l'appelant peut en accorder. Réservé à qui gère les
   * membres (pour les accorder) ou le workflow (pour restreindre une transition à des rôles).
   */
  async grantableRoles(caller: AuthzCaller, projectId: string): Promise<GrantableRole[]> {
    const held = await this.authz.keysAt(caller, { projectId })
    if (!held.has('project.members.manage') && !held.has('project.workflow.manage')) {
      throw new ForbiddenException()
    }

    return (await this.roles.listByScope('project')).map((role) => {
      const keys = keysOfRole(role)

      return {
        id: role.id,
        slug: role.slug,
        name: role.name,
        isSystem: role.isSystem,
        keys,
        grantable: keys.every((key) => held.has(key)),
      }
    })
  }

  async add(caller: AuthzCaller, projectId: string, input: NewMember): Promise<BindingView> {
    const role = await this.projectRole(input.role)
    await this.policy.assertCanGrant(caller, keysOfRole(role), { projectId })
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
      scopeType: 'project',
      scopeId: projectId,
      grantedById: caller.userId,
    })
    if (id === null) {
      throw conflict('already_granted')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'project.member_add', projectId, {
      bindingId: id,
      principalType: input.principalType,
      principalId: input.principalId,
      role: role.slug,
    })

    return this.one(projectId, id)
  }

  /** Change le rôle d'un accord ; le dernier administrateur du projet ne peut pas être rétrogradé. */
  async change(
    caller: AuthzCaller,
    projectId: string,
    bindingId: string,
    roleRef: string,
  ): Promise<BindingView> {
    const role = await this.projectRole(roleRef)
    await this.policy.assertCanGrant(caller, keysOfRole(role), { projectId })
    await this.assertHoldsCurrentRole(caller, projectId, bindingId)
    const result = await this.bindings.changeRole(
      { type: 'project', id: projectId },
      bindingId,
      role.id,
    )
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'duplicate') {
      throw conflict('already_granted')
    }
    if (result.kind === 'last_holder') {
      throw conflict('last_admin')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'project.member_change', projectId, {
      bindingId,
      principalType: result.before.principalType,
      principalId: result.before.principalId,
      from: result.before.roleSlug,
      to: result.roleSlug,
    })

    return this.one(projectId, bindingId)
  }

  async remove(caller: AuthzCaller, projectId: string, bindingId: string): Promise<void> {
    await this.assertHoldsCurrentRole(caller, projectId, bindingId)
    const result = await this.bindings.remove({ type: 'project', id: projectId }, bindingId)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'last_holder') {
      throw conflict('last_admin')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'project.member_remove', projectId, {
      bindingId,
      principalType: result.binding.principalType,
      principalId: result.binding.principalId,
      role: result.binding.roleSlug,
    })
  }

  /** Retirer ou rétrograder un accord demande de tenir les clés de son rôle actuel, comme pour l'accorder. */
  private async assertHoldsCurrentRole(
    caller: AuthzCaller,
    projectId: string,
    bindingId: string,
  ): Promise<void> {
    const current = await this.bindings.findAt({ type: 'project', id: projectId }, bindingId, false)
    if (current === null) {
      throw new NotFoundException()
    }
    await this.policy.assertCanGrant(caller, current.role.keys, { projectId })
  }

  /** Un rôle de projet désigné par son identifiant stable ou son identifiant ; tout autre est une requête invalide. */
  private async projectRole(ref: string): Promise<RoleRecord> {
    const role = await this.roles.findByRef(ref)
    if (role === null || role.scope !== 'project') {
      throw new BadRequestException('Requête invalide.')
    }

    return role
  }

  private async one(projectId: string, bindingId: string): Promise<BindingView> {
    const row = await this.bindings.findAt({ type: 'project', id: projectId }, bindingId, false)
    if (row === null) {
      throw new NotFoundException()
    }

    return toBindingView(row)
  }

  private record(
    caller: AuthzCaller,
    action: string,
    projectId: string,
    data: Record<string, string>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'project',
      targetId: projectId,
      data,
    })
  }
}
