// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { ServiceAccountService } from './service-account.service.js'
import type { GrantableRoleView, ServiceAccountGrantView } from './service-account.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import type { ProjectResource, SpaceResource } from '../authz/authz.types.js'
import { BindingRepo } from '../authz/binding.repo.js'
import type { BindingScope } from '../authz/binding.repo.js'
import type { GroupGrantRow } from '../authz/binding.types.js'
import { conflict } from '../authz/conflict.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { keysOfRole, missingKeys } from '../authz/role-keys.js'
import { RoleRepo } from '../authz/role.repo.js'
import { SpaceRepo } from '../spaces/space.repo.js'

export type NewServiceAccountGrant = { role: string; projectId?: string; spaceId?: string }

const toView = (row: GroupGrantRow, delegable: boolean): ServiceAccountGrantView => ({
  id: row.id,
  role: { id: row.role.id, slug: row.role.slug, name: row.role.name, isSystem: row.role.isSystem },
  scopeType: row.scopeType === 'space' ? 'space' : 'project',
  project: row.project,
  space: row.space,
  grantedAt: row.grantedAt,
  delegable,
})

/**
 * Accords d'un compte de service, sur des projets ou des espaces autonomes seulement. L'administrateur qui accorde
 * suit la règle de non-escalade : il tient lui-même toutes les clés du rôle sur la ressource. Un compte de service ne
 * compte jamais comme dernier administrateur (les contrôles de dernier détenteur ne lisent que les personnes).
 */
@Injectable()
export class ServiceAccountGrantsService {
  constructor(
    private readonly accounts: ServiceAccountService,
    private readonly bindings: BindingRepo,
    private readonly roles: RoleRepo,
    private readonly policy: GrantPolicy,
    private readonly authz: AuthzService,
    private readonly spaces: SpaceRepo,
    private readonly audit: AuditService,
  ) {}

  async list(caller: AuthzCaller, accountId: string): Promise<ServiceAccountGrantView[]> {
    await this.accounts.get(accountId)
    const rows = await this.bindings.listOfPrincipal('service_account', accountId)

    return Promise.all(
      rows.map(async (row) => {
        const resource: ProjectResource | SpaceResource | null =
          row.scopeType === 'space'
            ? row.space === null
              ? null
              : { spaceId: row.space.id, projectId: null }
            : row.project === null
              ? null
              : { projectId: row.project.id }
        const held = resource === null ? null : await this.authz.keysAt(caller, resource)

        return toView(row, held !== null && missingKeys(held, row.role.keys).length === 0)
      }),
    )
  }

  /**
   * Rôles de projet et d'espace que l'appelant peut accorder : ceux dont il tient toutes les clés à la portée
   * (règle de non-escalade). Un rôle qu'il ne pourrait accorder nulle part est absent ; l'accord sur une
   * ressource précise est contrôlé à nouveau à l'écriture.
   */
  async grantableRoles(caller: AuthzCaller): Promise<GrantableRoleView[]> {
    const views: GrantableRoleView[] = []
    for (const scope of ['project', 'space'] as const) {
      const held = await this.policy.heldAtScope(caller, scope)
      for (const role of await this.roles.listByScope(scope)) {
        if (missingKeys(held, keysOfRole(role)).length === 0) {
          views.push({
            id: role.id,
            slug: role.slug,
            name: role.name,
            scope,
            isSystem: role.isSystem,
          })
        }
      }
    }

    return views
  }

  async add(
    caller: AuthzCaller,
    accountId: string,
    input: NewServiceAccountGrant,
  ): Promise<ServiceAccountGrantView> {
    const account = await this.accounts.get(accountId)
    const onProject = input.projectId !== undefined
    const scopeId = (onProject ? input.projectId : input.spaceId) as string
    const role = await this.roles.findByRef(input.role)
    if (role === null || role.scope !== (onProject ? 'project' : 'space')) {
      throw new BadRequestException('Requête invalide.')
    }
    if (!onProject) {
      await this.assertStandaloneSpace(scopeId)
    }
    await this.policy.assertCanGrant(
      caller,
      keysOfRole(role),
      onProject ? { projectId: scopeId } : { spaceId: scopeId, projectId: null },
    )
    if (!account.active) {
      throw conflict('inactive_user')
    }
    const id = await this.bindings.create({
      principalType: 'service_account',
      principalId: accountId,
      roleId: role.id,
      scopeType: onProject ? 'project' : 'space',
      scopeId,
      grantedById: caller.userId,
    })
    if (id === null) {
      throw conflict('already_granted')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'service_account.grant_add', accountId, {
      bindingId: id,
      role: role.slug,
      scopeType: onProject ? 'project' : 'space',
      scopeId,
    })
    const added = (await this.bindings.listOfPrincipal('service_account', accountId)).find(
      (row) => row.id === id,
    )
    if (added === undefined) {
      throw new NotFoundException()
    }

    return toView(added, true)
  }

  async remove(caller: AuthzCaller, accountId: string, bindingId: string): Promise<void> {
    await this.accounts.get(accountId)
    const found = (await this.bindings.listOfPrincipal('service_account', accountId)).find(
      (row) => row.id === bindingId,
    )
    if (found === undefined) {
      throw new NotFoundException()
    }
    const scopeId = (found.project?.id ?? found.space?.id) as string
    const scope: BindingScope =
      found.scopeType === 'space'
        ? { type: 'space', id: scopeId }
        : { type: 'project', id: scopeId }
    const result = await this.bindings.remove(scope, bindingId)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind === 'last_holder') {
      throw conflict('last_admin')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'service_account.grant_remove', accountId, {
      bindingId,
      role: result.binding.roleSlug,
      scopeType: scope.type,
      scopeId,
    })
  }

  /** La base de connaissances d'un projet suit les accords du projet : seul un espace autonome reçoit un accord d'espace. */
  private async assertStandaloneSpace(spaceId: string): Promise<void> {
    const space = await this.spaces.findRow(spaceId)
    if (space === null || space.projectId !== null) {
      throw new BadRequestException('Requête invalide.')
    }
    if (space.archivedAt !== null) {
      throw conflict('space_archived')
    }
  }

  private record(
    caller: AuthzCaller,
    action: string,
    accountId: string,
    data: Record<string, string>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'service_account',
      targetId: accountId,
      data,
    })
  }
}
