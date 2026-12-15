// -- Imports bibliothèques --
import { INSTANCE_ADMIN_ROLE, PROJECT_ADMIN_ROLE, SPACE_ADMIN_ROLE } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { GrantRow } from './authz.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/** Client de la base ou d'une transaction ouverte. */
export type Db = PrismaService | Prisma.TransactionClient

/**
 * Compte `u` (une personne : un compte de service n'est jamais un détenteur à protéger) qui tient le rôle
 * d'administrateur de l'instance, par un accord direct ou par un groupe.
 */
const HOLDS_INSTANCE_ADMIN = Prisma.sql`u."kind" = 'person' AND EXISTS (
  SELECT 1 FROM "role_binding" b JOIN "role" r ON r."id" = b."role_id"
  WHERE r."slug" = ${INSTANCE_ADMIN_ROLE} AND b."scope_type" = 'instance'
    AND ((b."principal_type" = 'user' AND b."principal_id" = u."id")
      OR (b."principal_type" = 'group' AND b."principal_id" IN (
        SELECT m."group_id" FROM "group_member" m WHERE m."user_id" = u."id")))
)`

/** Clé de du verrou consultatif qui sérialise tout changement pouvant retirer un administrateur. */
const ADMIN_LOCK_KEY = 4_242_001

/** Clé du verrou consultatif qui sérialise tout changement pouvant retirer le dernier administrateur d'un projet. */
const PROJECT_ADMIN_LOCK_KEY = 4_242_002

/** Identifiants des projets qui ont au moins un compte actif administrateur (accord direct ou par groupe). */
const PROJECTS_WITH_ADMIN = Prisma.sql`SELECT DISTINCT b."scope_id" AS "id"
  FROM "role_binding" b JOIN "role" r ON r."id" = b."role_id"
  WHERE r."slug" = ${PROJECT_ADMIN_ROLE} AND b."scope_type" = 'project' AND EXISTS (
    SELECT 1 FROM "user" u WHERE u."status" = 'active' AND u."kind" = 'person'
      AND ((b."principal_type" = 'user' AND b."principal_id" = u."id")
        OR (b."principal_type" = 'group' AND EXISTS (
          SELECT 1 FROM "group_member" m WHERE m."group_id" = b."principal_id" AND m."user_id" = u."id"))))`

/** Clé du verrou consultatif qui sérialise tout changement pouvant retirer le dernier administrateur d'un espace. */
const SPACE_ADMIN_LOCK_KEY = 4_242_003

/** Identifiants des espaces autonomes qui ont au moins un compte actif administrateur (accord direct ou par groupe). */
const SPACES_WITH_ADMIN = Prisma.sql`SELECT DISTINCT b."scope_id" AS "id"
  FROM "role_binding" b JOIN "role" r ON r."id" = b."role_id"
  WHERE r."slug" = ${SPACE_ADMIN_ROLE} AND b."scope_type" = 'space' AND EXISTS (
    SELECT 1 FROM "user" u WHERE u."status" = 'active' AND u."kind" = 'person'
      AND ((b."principal_type" = 'user' AND b."principal_id" = u."id")
        OR (b."principal_type" = 'group' AND EXISTS (
          SELECT 1 FROM "group_member" m WHERE m."group_id" = b."principal_id" AND m."user_id" = u."id"))))`

/** Refus interne qui défait la transaction : un administrateur de l'instance ou d'un projet disparaîtrait. */
class LastHolderError extends Error {}

/** Résultat d'une écriture défaite parce qu'elle retirait le dernier administrateur. */
export const LAST_HOLDER = 'last_holder' as const

/** Ce qu'une écriture peut retirer : un administrateur de l'instance, d'un projet ou d'un espace. */
export type HolderGuard = { instance?: boolean; projects?: boolean; spaces?: boolean }

/** Lectures et écritures de la base qui servent l'évaluation des droits. */
@Injectable()
export class AuthzRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Statut du compte, ou `null` quand il n'existe pas. */
  async userStatus(userId: string): Promise<'invited' | 'active' | 'deactivated' | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    })

    return user?.status ?? null
  }

  /**
   * Accords du compte : les siens et ceux de ses groupes, avec le rôle de chacun. Un compte de service ne reçoit que
   * ses propres accords de projet et d'espace : ni groupe, ni rôle d'instance. Un invité n'en reçoit aucun, quoi que
   * disent les tables : il ne lit que par ses partages.
   */
  async grantsOf(userId: string): Promise<GrantRow[]> {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kind: true },
    })
    if (account?.kind === 'guest') {
      return []
    }
    const service = account?.kind === 'service_account'
    const memberships = service
      ? []
      : await this.prisma.groupMember.findMany({ where: { userId }, select: { groupId: true } })
    const bindings = await this.prisma.roleBinding.findMany({
      where: service
        ? { principalType: 'service_account', principalId: userId, scopeType: { not: 'instance' } }
        : {
            OR: [
              { principalType: 'user', principalId: userId },
              {
                principalType: 'group',
                principalId: { in: memberships.map((row) => row.groupId) },
              },
            ],
          },
      select: {
        scopeType: true,
        scopeId: true,
        role: { select: { slug: true, scope: true, isSystem: true, keys: true } },
      },
    })

    return bindings.map((binding) => ({
      roleSlug: binding.role.slug,
      roleScope: binding.role.scope,
      isSystem: binding.role.isSystem,
      roleKeys: binding.role.keys,
      scopeType: binding.scopeType,
      scopeId: binding.scopeId,
    }))
  }

  /** Parmi ces comptes, ceux qui tiennent le rôle d'administrateur de l'instance (accord direct ou groupe). */
  async instanceAdminIdsAmong(ids: readonly string[], db: Db = this.prisma): Promise<Set<string>> {
    if (ids.length === 0) {
      return new Set()
    }
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT u."id" FROM "user" u
      WHERE u."id" = ANY(${[...ids]}::uuid[]) AND ${HOLDS_INSTANCE_ADMIN}`

    return new Set(rows.map((row) => row.id))
  }

  /** Vrai quand au moins un compte actif tient le rôle d'administrateur de l'instance. */
  async hasActiveInstanceAdmin(): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ found: number }[]>`
      SELECT 1 AS found FROM "user" u
      WHERE u."status" = 'active' AND ${HOLDS_INSTANCE_ADMIN} LIMIT 1`

    return rows.length > 0
  }

  /**
   * Sérialise les changements qui peuvent retirer un administrateur : verrou consultatif de la transaction,
   * puis verrou de ligne sur les administrateurs actifs. Le verrou consultatif couvre aussi un retrait qui ne
   * touche aucune ligne de compte (accord direct ou groupe) ; les contrôles qui suivent lisent donc un état
   * que personne d'autre ne modifie.
   */
  async lockInstanceAdmins(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${Prisma.raw(String(ADMIN_LOCK_KEY))})`
    await tx.$queryRaw`
      SELECT u."id" FROM "user" u
      WHERE u."status" = 'active' AND ${HOLDS_INSTANCE_ADMIN} FOR UPDATE OF u`
  }

  async countActiveInstanceAdmins(tx: Prisma.TransactionClient): Promise<number> {
    const rows = await tx.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM "user" u
      WHERE u."status" = 'active' AND ${HOLDS_INSTANCE_ADMIN}`

    return rows[0]?.total ?? 0
  }

  /** Accorde le rôle d'administrateur de l'instance ; sans effet si l'accord direct existe déjà. */
  async grantInstanceAdmin(
    db: Prisma.TransactionClient,
    userId: string,
    grantedById: string | null,
  ): Promise<void> {
    const role = await db.role.findUniqueOrThrow({
      where: { slug: INSTANCE_ADMIN_ROLE },
      select: { id: true },
    })
    await db.roleBinding.createMany({
      data: [
        {
          principalType: 'user',
          principalId: userId,
          roleId: role.id,
          scopeType: 'instance',
          grantedById,
        },
      ],
      skipDuplicates: true,
    })
  }

  /** Retire l'accord direct du rôle d'administrateur de l'instance ; un accord par groupe n'est pas touché. */
  async revokeInstanceAdmin(db: Prisma.TransactionClient, userId: string): Promise<void> {
    await db.roleBinding.deleteMany({
      where: {
        principalType: 'user',
        principalId: userId,
        scopeType: 'instance',
        role: { slug: INSTANCE_ADMIN_ROLE },
      },
    })
  }

  /**
   * Exécute une écriture qui peut retirer un administrateur, sous les verrous des cas concernés (l'instance
   * d'abord, puis les projets, puis les espaces : un seul ordre, pas d'interblocage). Les administrateurs sont
   * comptés avant et après, dans la même transaction : si l'instance, un projet ou un espace qui en avait un n'en a plus, tout est défait
   * et le résultat est `LAST_HOLDER`.
   */
  async withLastHolderGuard<T>(
    guard: HolderGuard,
    change: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T | typeof LAST_HOLDER> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (guard.instance === true) {
          await this.lockInstanceAdmins(tx)
        }
        if (guard.projects === true) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${Prisma.raw(String(PROJECT_ADMIN_LOCK_KEY))})`
        }
        if (guard.spaces === true) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${Prisma.raw(String(SPACE_ADMIN_LOCK_KEY))})`
        }
        const instanceBefore =
          guard.instance === true ? await this.countActiveInstanceAdmins(tx) : 0
        const projectsBefore =
          guard.projects === true ? await this.projectsWithAdmin(tx) : new Set<string>()
        const spacesBefore =
          guard.spaces === true ? await this.spacesWithAdmin(tx) : new Set<string>()
        const result = await change(tx)
        if (instanceBefore > 0 && (await this.countActiveInstanceAdmins(tx)) === 0) {
          throw new LastHolderError()
        }
        if (projectsBefore.size > 0) {
          const after = await this.projectsWithAdmin(tx)
          if ([...projectsBefore].some((id) => !after.has(id))) {
            throw new LastHolderError()
          }
        }

        if (spacesBefore.size > 0) {
          const after = await this.spacesWithAdmin(tx)
          if ([...spacesBefore].some((id) => !after.has(id))) {
            throw new LastHolderError()
          }
        }

        return result
      })
    } catch (error) {
      if (error instanceof LastHolderError) {
        return LAST_HOLDER
      }
      throw error
    }
  }

  private async spacesWithAdmin(tx: Prisma.TransactionClient): Promise<Set<string>> {
    const rows = await tx.$queryRaw<{ id: string }[]>(SPACES_WITH_ADMIN)

    return new Set(rows.map((row) => row.id))
  }

  private async projectsWithAdmin(tx: Prisma.TransactionClient): Promise<Set<string>> {
    const rows = await tx.$queryRaw<{ id: string }[]>(PROJECTS_WITH_ADMIN)

    return new Set(rows.map((row) => row.id))
  }
}
