// -- Imports bibliothèques --
import type { RoleScope } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import { conflict } from '../authz/conflict.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { GroupRepo } from '../authz/group.repo.js'
import type { GroupMemberRecord, GroupRecord } from '../authz/group.repo.js'

/** Accord d'un groupe ; le projet n'est nommé qu'à qui l'administre ou le lit, l'espace qu'à qui administre les projets. */
export type GroupGrantView = {
  id: string
  role: { id: string; slug: string; name: string; isSystem: boolean }
  scope: RoleScope
  project: { id: string; key: string; name: string } | null
  space: { id: string; key: string; name: string } | null
  grantedAt: Date
}

export type GroupDetail = {
  group: GroupRecord
  members: GroupMemberRecord[]
  grants: GroupGrantView[]
}

/** Groupes locaux : nom, membres et accords qu'ils portent. */
@Injectable()
export class GroupAdminService {
  constructor(
    private readonly groups: GroupRepo,
    private readonly bindings: BindingRepo,
    private readonly policy: GrantPolicy,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  list(): Promise<GroupRecord[]> {
    return this.groups.list()
  }

  async detail(caller: AuthzCaller, id: string): Promise<GroupDetail> {
    const group = await this.require(id)
    const [members, grants, instanceKeys, readable] = await Promise.all([
      this.groups.members(id),
      this.bindings.listOfGroup(id),
      this.authz.keysAt(caller),
      this.authz.readableProjectIds(caller),
    ])
    const seesAll = instanceKeys.has('instance.projects.administer')

    return {
      group,
      members,
      grants: grants.map((grant) => ({
        id: grant.id,
        role: {
          id: grant.role.id,
          slug: grant.role.slug,
          name: grant.role.name,
          isSystem: grant.role.isSystem,
        },
        scope: grant.scopeType,
        project:
          grant.project !== null && (seesAll || readable.includes(grant.project.id))
            ? grant.project
            : null,
        space: seesAll ? grant.space : null,
        grantedAt: grant.grantedAt,
      })),
    }
  }

  async create(caller: AuthzCaller, name: string): Promise<GroupRecord> {
    const group = await this.groups.create(name)
    if (group === null) {
      throw conflict('name_taken')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'group.create', group.id, { name })

    return group
  }

  async rename(caller: AuthzCaller, id: string, name: string): Promise<GroupRecord> {
    const before = await this.require(id)
    const result = await this.groups.rename(id, name)
    if (result === 'name_taken') {
      throw conflict('name_taken')
    }
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'group.update', id, { nameBefore: before.name, nameAfter: name })

    return this.require(id)
  }

  /** Supprime le groupe et ses accords ; refusé quand il porte le dernier administrateur de l'instance ou d'un projet. */
  async delete(caller: AuthzCaller, id: string): Promise<void> {
    const group = await this.require(id)
    const result = await this.groups.delete(id)
    if (result === 'last_holder') {
      throw conflict('last_admin')
    }
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'group.delete', id, { name: group.name })
  }

  /**
   * Ajoute un compte actif. Entrer dans un groupe revient à recevoir ses accords : l'appelant doit tenir toutes
   * les clés de chacun d'eux, à l'instance et sur chaque projet visé.
   */
  async addMember(
    caller: AuthzCaller,
    groupId: string,
    userId: string,
  ): Promise<GroupMemberRecord> {
    await this.require(groupId)
    for (const grant of await this.bindings.listOfGroup(groupId)) {
      await this.policy.assertCanGrant(
        caller,
        grant.role.keys,
        grant.space === null
          ? grant.project === null
            ? undefined
            : { projectId: grant.project.id }
          : { spaceId: grant.space.id, projectId: null },
      )
    }
    const state = await this.bindings.principalState('user', userId)
    if (state === 'unknown') {
      throw new BadRequestException('Requête invalide.')
    }
    if (state === 'inactive') {
      throw conflict('inactive_user')
    }
    if (!(await this.groups.addMember(groupId, userId))) {
      throw conflict('already_member')
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'group.member_add', groupId, { userId })
    const member = (await this.groups.members(groupId)).find((row) => row.id === userId)
    if (member === undefined) {
      throw new NotFoundException()
    }

    return member
  }

  async removeMember(caller: AuthzCaller, groupId: string, userId: string): Promise<void> {
    await this.require(groupId)
    const result = await this.groups.removeMember(groupId, userId)
    if (result === 'last_holder') {
      throw conflict('last_admin')
    }
    if (result === 'not_found') {
      throw new NotFoundException()
    }
    await this.authz.bumpVersion()
    await this.record(caller, 'group.member_remove', groupId, { userId })
  }

  private async require(id: string): Promise<GroupRecord> {
    const group = await this.groups.find(id)
    if (group === null) {
      throw new NotFoundException()
    }

    return group
  }

  private record(
    caller: AuthzCaller,
    action: string,
    groupId: string,
    data: Record<string, string>,
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'group',
      targetId: groupId,
      data,
    })
  }
}
