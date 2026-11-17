// -- Imports bibliothèques --
import { checkRoleKeys, isSystemRoleSlug } from '@jalon/shared'
import type { RoleScope } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Clés refusées à l'écriture d'un rôle : inconnues du catalogue ou invalides pour sa portée. */
export class InvalidRoleKeysError extends Error {
  constructor(readonly rejected: readonly unknown[]) {
    super(`Clés invalides pour ce rôle : ${rejected.map(String).join(', ')}`)
  }
}

/** L'identifiant d'un rôle système n'est pas disponible pour un rôle personnalisé. */
export class ReservedRoleSlugError extends Error {
  constructor(readonly slug: string) {
    super(`Identifiant de rôle réservé : ${slug}`)
  }
}

export type NewCustomRole = {
  slug: string
  name: string
  scope: RoleScope
  keys: readonly string[]
}

export type CustomRoleRecord = {
  id: string
  slug: string
  name: string
  scope: RoleScope
  keys: string[]
}

/** Un rôle (système ou personnalisé) tel que stocké ; les clés d'un rôle système ne sont pas lues ici. */
export type RoleRecord = CustomRoleRecord & { isSystem: boolean }

export type RoleWithUsage = RoleRecord & { grantCount: number }

export type CustomRoleChange = { name?: string; keys?: readonly string[] }

const ROLE_SELECTION = {
  id: true,
  slug: true,
  name: true,
  scope: true,
  keys: true,
  isSystem: true,
} as const

const isForeignKeyViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2003'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

@Injectable()
export class RoleRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Crée un rôle personnalisé. Les clés sont contrôlées contre le catalogue et la portée avant l'écriture ;
   * l'identifiant d'un rôle système est réservé.
   */
  async createCustom(input: NewCustomRole): Promise<CustomRoleRecord> {
    if (isSystemRoleSlug(input.slug)) {
      throw new ReservedRoleSlugError(input.slug)
    }
    const { valid, rejected } = checkRoleKeys(input.scope, input.keys)
    if (rejected.length > 0) {
      throw new InvalidRoleKeysError(rejected)
    }

    return this.prisma.role.create({
      data: {
        slug: input.slug,
        name: input.name,
        scope: input.scope,
        keys: valid,
        isSystem: false,
      },
      select: { id: true, slug: true, name: true, scope: true, keys: true },
    })
  }

  /** Tous les rôles avec le nombre d'accords qui les portent : système d'abord, puis par nom. */
  async listWithUsage(): Promise<RoleWithUsage[]> {
    const rows = await this.prisma.role.findMany({
      select: { ...ROLE_SELECTION, _count: { select: { bindings: true } } },
      orderBy: [{ scope: 'asc' }, { isSystem: 'desc' }, { name: 'asc' }],
    })

    return rows.map(({ _count, ...role }) => ({ ...role, grantCount: _count.bindings }))
  }

  /** Rôles d'une portée, pour proposer ceux qu'on peut accorder. */
  listByScope(scope: RoleScope): Promise<RoleRecord[]> {
    return this.prisma.role.findMany({
      where: { scope },
      select: ROLE_SELECTION,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    })
  }

  findById(id: string): Promise<RoleRecord | null> {
    return this.prisma.role.findUnique({ where: { id }, select: ROLE_SELECTION })
  }

  /** Un rôle désigné par son identifiant ou par son identifiant stable (`project-admin`). */
  findByRef(ref: string): Promise<RoleRecord | null> {
    return this.prisma.role.findUnique({
      where: UUID.test(ref) ? { id: ref } : { slug: ref },
      select: ROLE_SELECTION,
    })
  }

  /** Change le nom et les clés d'un rôle personnalisé ; `null` quand le rôle n'existe pas ou est un rôle système. */
  async updateCustom(id: string, change: CustomRoleChange): Promise<RoleRecord | null> {
    const current = await this.prisma.role.findFirst({
      where: { id, isSystem: false },
      select: { scope: true },
    })
    if (current === null) {
      return null
    }
    const keys = change.keys === undefined ? undefined : this.validKeys(current.scope, change.keys)
    const updated = await this.prisma.role.updateManyAndReturn({
      where: { id, isSystem: false },
      data: {
        ...(change.name === undefined ? {} : { name: change.name }),
        ...(keys === undefined ? {} : { keys }),
      },
      select: ROLE_SELECTION,
    })

    return updated[0] ?? null
  }

  /** Supprime un rôle personnalisé inutilisé : `in_use` tant qu'un accord le porte (la clé étrangère le garantit). */
  async deleteCustom(id: string): Promise<'deleted' | 'not_found' | 'in_use'> {
    try {
      const result = await this.prisma.role.deleteMany({ where: { id, isSystem: false } })

      return result.count === 0 ? 'not_found' : 'deleted'
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        return 'in_use'
      }
      throw error
    }
  }

  private validKeys(scope: RoleScope, keys: readonly string[]): string[] {
    const { valid, rejected } = checkRoleKeys(scope, keys)
    if (rejected.length > 0) {
      throw new InvalidRoleKeysError(rejected)
    }

    return valid
  }
}
