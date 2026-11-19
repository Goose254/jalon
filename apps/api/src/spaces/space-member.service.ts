// -- Imports bibliothèques --
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import { SpaceRepo } from './space.repo.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import type { BindingScope } from '../authz/binding.repo.js'
import { toBindingView } from '../authz/binding.view.js'
import type { BindingView } from '../authz/binding.view.js'
import { conflict } from '../authz/conflict.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { keysOfRole } from '../authz/role-keys.js'
import { RoleRepo } from '../authz/role.repo.js'
import type { RoleRecord } from '../authz/role.repo.js'
import type { GrantableRole, NewMember } from '../projects/project-member.service.js'

/** Membres d'un espace autonome : accords de comptes et de groupes, sans jamais accorder plus que l'appelant ne tient. */
@Injectable()
export class SpaceMemberService {
  constructor(
    private readonly spaces: SpaceRepo,
    private readonly bindings: BindingRepo,
    private readonly roles: RoleRepo,
    private readonly policy: GrantPolicy,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  /** Les accords de l'espace ; ceux du projet pour sa base de connaissances, qui n'en a pas en propre. */
  async list(spaceId: string): Promise<BindingView[]> {
    const space = await this.spaces.findRow(spaceId)
    if (space === null) {
      throw new NotFoundException()
    }
    const scope: BindingScope =
      space.projectId === null
        ? { type: 'space', id: spaceId }
        : { type: 'project', id: space.projectId }

    return (await this.bindings.listAt(scope, false)).map(toBindingView)
  }

  /** Rôles d'espace, système et personnalisés, avec ce que l'appelant peut en accorder. Réservé à qui gère les membres. */
  async grantableRoles(caller: AuthzCaller, spaceId: string): Promise<GrantableRole[]> {
    const held = await this.authz.keysAt(caller, { spaceId })
    if (!held.has('space.members.manage')) {
      throw new ForbiddenException()
    }

    return (await this.roles.listByScope('space')).map((role) => {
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

  async add(caller: AuthzCaller, spaceId: string, input: NewMember): Promise<BindingView> {
    await this.assertWritable(spaceId)
    const role = await this.spaceRole(input.role)
    await this.policy.assertCanGrant(caller, keysOfRole(role), { spaceId })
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
      scopeType: 'space',
      scopeId: spaceId,
      grantedById: caller.userId,
    })
    if (id === null) {
      throw conflict('already_granted')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'space.member_add', spaceId, {
      bindingId: id,
      principalType: input.principalType,
      principalId: input.principalId,
      role: role.slug,
    })

    return this.one(spaceId, id)
  }

  /** Change le rôle d'un accord ; le dernier administrateur de l'espace ne peut pas être rétrogradé. */
  async change(
    caller: AuthzCaller,
    spaceId: string,
    bindingId: string,
    roleRef: string,
  ): Promise<BindingView> {
    await this.assertWritable(spaceId)
    const role = await this.spaceRole(roleRef)
    await this.policy.assertCanGrant(caller, keysOfRole(role), { spaceId })
    await this.assertHoldsCurrentRole(caller, spaceId, bindingId)
    const result = await this.bindings.changeRole(
      { type: 'space', id: spaceId },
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
    await this.record(caller, 'space.member_change', spaceId, {
      bindingId,
      principalType: result.before.principalType,
      principalId: result.before.principalId,
      from: result.before.roleSlug,
      to: result.roleSlug,
    })

    return this.one(spaceId, bindingId)
  }

  async remove(caller: AuthzCaller, spaceId: string, bindingId: string): Promise<void> {
    await this.assertWritable(spaceId)
    await this.assertHoldsCurrentRole(caller, spaceId, bindingId)
    const result = await this.bindings.remove({ type: 'space', id: spaceId }, bindingId)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'last_holder') {
      throw conflict('last_admin')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'space.member_remove', spaceId, {
      bindingId,
      principalType: result.binding.principalType,
      principalId: result.binding.principalId,
      role: result.binding.roleSlug,
    })
  }

  /** Retirer ou rétrograder un accord demande de tenir les clés de son rôle actuel, comme pour l'accorder. */
  private async assertHoldsCurrentRole(
    caller: AuthzCaller,
    spaceId: string,
    bindingId: string,
  ): Promise<void> {
    const current = await this.bindings.findAt({ type: 'space', id: spaceId }, bindingId, false)
    if (current === null) {
      throw new NotFoundException()
    }
    await this.policy.assertCanGrant(caller, current.role.keys, { spaceId })
  }

  /** Les membres d'un espace archivé ne changent plus : 409. */
  private async assertWritable(spaceId: string): Promise<void> {
    const space = await this.spaces.findRow(spaceId)
    if (space === null) {
      throw new NotFoundException()
    }
    if (space.archivedAt !== null) {
      throw conflict('space_archived')
    }
  }

  /** Un rôle d'espace désigné par son identifiant stable ou son identifiant ; tout autre est une requête invalide. */
  private async spaceRole(ref: string): Promise<RoleRecord> {
    const role = await this.roles.findByRef(ref)
    if (role === null || role.scope !== 'space') {
      throw new BadRequestException('Requête invalide.')
    }

    return role
  }

  private async one(spaceId: string, bindingId: string): Promise<BindingView> {
    const row = await this.bindings.findAt({ type: 'space', id: spaceId }, bindingId, false)
    if (row === null) {
      throw new NotFoundException()
    }

    return toBindingView(row)
  }

  private record(
    caller: AuthzCaller,
    action: string,
    spaceId: string,
    data: Record<string, string>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'space',
      targetId: spaceId,
      data,
    })
  }
}
