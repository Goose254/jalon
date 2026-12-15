// -- Imports bibliothèques --
import type { RoleScope } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AuthzRepo, LAST_HOLDER } from './authz.repo.js'
import type {
  BindingRole,
  BindingRow,
  BindingSummary,
  GroupGrantRow,
  NewBinding,
  PrincipalState,
  PrincipalType,
} from './binding.types.js'
import { keysOfRole } from './role-keys.js'
import { PrismaService } from '../database/prisma.service.js'
import { toUserRef } from '../identity/user-ref.js'

const ROLE_SELECTION = {
  id: true,
  slug: true,
  name: true,
  scope: true,
  isSystem: true,
  keys: true,
} as const

const toRole = (role: {
  id: string
  slug: string
  name: string
  scope: RoleScope
  isSystem: boolean
  keys: string[]
}): BindingRole => ({
  id: role.id,
  slug: role.slug,
  name: role.name,
  scope: role.scope,
  isSystem: role.isSystem,
  keys: keysOfRole(role),
})

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

export type RemoveResult =
  { kind: 'removed'; binding: BindingSummary } | { kind: 'not_found' } | { kind: 'last_holder' }

export type ChangeResult =
  | { kind: 'changed'; before: BindingSummary; roleSlug: string }
  | { kind: 'not_found' }
  | { kind: 'duplicate' }
  | { kind: 'last_holder' }

/** Où vit l'accord : l'instance, un projet ou un espace. Toute lecture et toute écriture d'un accord est bornée par cette portée. */
export type BindingScope =
  { type: 'instance' } | { type: 'project'; id: string } | { type: 'space'; id: string }

const whereScope = (
  scope: BindingScope,
):
  { scopeType: 'instance'; scopeId: null } | { scopeType: 'project' | 'space'; scopeId: string } =>
  scope.type === 'instance'
    ? { scopeType: 'instance', scopeId: null }
    : { scopeType: scope.type, scopeId: scope.id }

const guardOf = (
  scope: BindingScope,
): { instance: boolean; projects: boolean; spaces: boolean } => ({
  instance: scope.type === 'instance',
  projects: scope.type === 'project',
  spaces: scope.type === 'space',
})

/** Accords (rôle donné à un compte ou à un groupe) : lectures par portée et écritures gardées par le dernier administrateur. */
@Injectable()
export class BindingRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthzRepo,
  ) {}

  /** Accords d'une portée avec leur détenteur, les comptes avant les groupes puis par nom. */
  async listAt(scope: BindingScope, withEmail: boolean): Promise<BindingRow[]> {
    const rows = await this.prisma.roleBinding.findMany({
      where: whereScope(scope),
      select: {
        id: true,
        principalType: true,
        principalId: true,
        scopeType: true,
        scopeId: true,
        selfGranted: true,
        grantedAt: true,
        role: { select: ROLE_SELECTION },
      },
      orderBy: [{ grantedAt: 'asc' }, { id: 'asc' }],
    })
    // Un compte de service est aussi une ligne de "user" : son nom et son état s'y lisent comme ceux d'une personne.
    const userIds = rows
      .filter((row) => row.principalType !== 'group')
      .map((row) => row.principalId)
    const groupIds = rows
      .filter((row) => row.principalType === 'group')
      .map((row) => row.principalId)
    const [users, groups] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          displayName: true,
          email: true,
          jobTitle: true,
          status: true,
          kind: true,
          avatarKind: true,
          avatarColor: true,
          avatarPreset: true,
          avatarVersion: true,
        },
      }),
      this.prisma.group.findMany({
        where: { id: { in: groupIds } },
        select: { id: true, name: true, _count: { select: { members: true } } },
      }),
    ])
    const userById = new Map(users.map((user) => [user.id, user]))
    const groupById = new Map(groups.map((group) => [group.id, group]))

    return rows
      .map((row): BindingRow => {
        const user = userById.get(row.principalId)
        const group = groupById.get(row.principalId)

        return {
          id: row.id,
          principalType: row.principalType,
          principalId: row.principalId,
          name: user?.displayName ?? group?.name ?? '',
          email: withEmail && row.principalType === 'user' ? (user?.email ?? null) : null,
          jobTitle: row.principalType === 'user' ? (user?.jobTitle ?? null) : null,
          avatar: user === undefined ? null : toUserRef(user).avatar,
          active: row.principalType === 'group' || user?.status === 'active',
          memberCount: group === undefined ? null : group._count.members,
          role: toRole(row.role),
          scopeType: row.scopeType,
          scopeId: row.scopeId,
          selfGranted: row.selfGranted,
          grantedAt: row.grantedAt,
        }
      })
      .sort(
        (a, b) =>
          Number(a.principalType === 'group') - Number(b.principalType === 'group') ||
          a.name.localeCompare(b.name),
      )
  }

  /** Rôles que le compte tient sur le projet, par un accord direct ou par un groupe. */
  async roleIdsOnProject(userId: string, projectId: string): Promise<Set<string>> {
    const memberships = await this.prisma.groupMember.findMany({
      where: { userId },
      select: { groupId: true },
    })
    const bindings = await this.prisma.roleBinding.findMany({
      where: {
        scopeType: 'project',
        scopeId: projectId,
        OR: [
          { principalType: 'user', principalId: userId },
          { principalType: 'group', principalId: { in: memberships.map((row) => row.groupId) } },
        ],
      },
      select: { roleId: true },
    })

    return new Set(bindings.map((binding) => binding.roleId))
  }

  /** Un accord de la portée, ou `null` quand il n'y est pas. */
  async findAt(scope: BindingScope, id: string, withEmail: boolean): Promise<BindingRow | null> {
    return (await this.listAt(scope, withEmail)).find((row) => row.id === id) ?? null
  }

  /** Accords qu'un groupe détient, à l'instance et sur des projets. */
  listOfGroup(groupId: string): Promise<GroupGrantRow[]> {
    return this.listOfPrincipal('group', groupId)
  }

  /** Accords qu'un détenteur (groupe ou compte de service) porte, avec le projet ou l'espace qu'ils visent. */
  async listOfPrincipal(type: PrincipalType, principalId: string): Promise<GroupGrantRow[]> {
    const rows = await this.prisma.roleBinding.findMany({
      where: { principalType: type, principalId },
      select: {
        id: true,
        scopeType: true,
        scopeId: true,
        grantedAt: true,
        role: { select: ROLE_SELECTION },
      },
      orderBy: [{ grantedAt: 'asc' }, { id: 'asc' }],
    })
    const scopeIds = (type: RoleScope): string[] =>
      rows.flatMap((row) => (row.scopeId !== null && row.scopeType === type ? [row.scopeId] : []))
    const [projects, spaces] = await Promise.all([
      this.prisma.project.findMany({
        where: { id: { in: scopeIds('project') } },
        select: { id: true, key: true, name: true },
      }),
      this.prisma.space.findMany({
        where: { id: { in: scopeIds('space') } },
        select: { id: true, key: true, name: true },
      }),
    ])
    const projectById = new Map(projects.map((project) => [project.id, project]))
    const spaceById = new Map(spaces.map((space) => [space.id, space]))

    return rows.map((row) => ({
      id: row.id,
      role: toRole(row.role),
      scopeType: row.scopeType,
      project:
        row.scopeType === 'project' && row.scopeId !== null
          ? (projectById.get(row.scopeId) ?? null)
          : null,
      space:
        row.scopeType === 'space' && row.scopeId !== null
          ? (spaceById.get(row.scopeId) ?? null)
          : null,
      grantedAt: row.grantedAt,
    }))
  }

  /**
   * Un compte actif, un compte de service actif ou un groupe existant peut recevoir un accord ; tout le reste est
   * inconnu ou inactif. Le genre du compte doit être celui du type demandé : une personne n'est pas un
   * `service_account` et inversement, et un invité n'est jamais rien de tout cela (ni accord, ni groupe).
   */
  async principalState(type: PrincipalType, id: string): Promise<PrincipalState> {
    if (type === 'group') {
      return (await this.prisma.group.count({ where: { id } })) > 0 ? 'ok' : 'unknown'
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { status: true, kind: true },
    })
    if (
      user === null ||
      user.kind !== (type === 'service_account' ? 'service_account' : 'person')
    ) {
      return 'unknown'
    }

    return user.status === 'active' ? 'ok' : 'inactive'
  }

  /** Crée l'accord ; `null` quand le même rôle est déjà accordé au même détenteur sur la même portée. */
  async create(input: NewBinding): Promise<string | null> {
    try {
      const created = await this.prisma.roleBinding.create({
        data: { ...input, selfGranted: input.selfGranted ?? false },
        select: { id: true },
      })

      return created.id
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  /** Change le rôle d'un accord de la portée ; le dernier administrateur d'un projet ne peut pas être rétrogradé. */
  async changeRole(scope: BindingScope, bindingId: string, roleId: string): Promise<ChangeResult> {
    try {
      const result = await this.authz.withLastHolderGuard(
        guardOf(scope),
        async (tx): Promise<ChangeResult> => {
          const found = await tx.roleBinding.findFirst({
            where: { id: bindingId, ...whereScope(scope) },
            select: {
              principalType: true,
              principalId: true,
              role: { select: { slug: true } },
            },
          })
          if (found === null) {
            return { kind: 'not_found' }
          }
          const next = await tx.role.findUniqueOrThrow({
            where: { id: roleId },
            select: { slug: true },
          })
          await tx.roleBinding.update({ where: { id: bindingId }, data: { roleId } })

          return {
            kind: 'changed',
            before: {
              principalType: found.principalType,
              principalId: found.principalId,
              roleSlug: found.role.slug,
            },
            roleSlug: next.slug,
          }
        },
      )

      return result === LAST_HOLDER ? { kind: 'last_holder' } : result
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { kind: 'duplicate' }
      }
      throw error
    }
  }

  /** Retire un accord de la portée ; le dernier administrateur (de l'instance ou du projet) reste en place. */
  async remove(scope: BindingScope, bindingId: string): Promise<RemoveResult> {
    const result = await this.authz.withLastHolderGuard(
      guardOf(scope),
      async (tx): Promise<RemoveResult> => {
        const found = await tx.roleBinding.findFirst({
          where: { id: bindingId, ...whereScope(scope) },
          select: { principalType: true, principalId: true, role: { select: { slug: true } } },
        })
        if (found === null) {
          return { kind: 'not_found' }
        }
        await tx.roleBinding.delete({ where: { id: bindingId } })

        return {
          kind: 'removed',
          binding: {
            principalType: found.principalType,
            principalId: found.principalId,
            roleSlug: found.role.slug,
          },
        }
      },
    )

    return result === LAST_HOLDER ? { kind: 'last_holder' } : result
  }
}
