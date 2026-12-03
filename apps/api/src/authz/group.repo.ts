// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AuthzRepo, LAST_HOLDER } from './authz.repo.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRef } from '../identity/user-ref.js'

export type GroupRecord = { id: string; name: string; memberCount: number }

export type GroupMemberRecord = {
  id: string
  displayName: string
  email: string
  status: 'invited' | 'active' | 'deactivated'
  avatar: AvatarRef
}

export type GroupChange = 'changed' | 'not_found' | 'name_taken' | 'last_holder'

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

const SELECTION = { id: true, name: true, _count: { select: { members: true } } } as const

const toRecord = (row: { id: string; name: string; _count: { members: number } }): GroupRecord => ({
  id: row.id,
  name: row.name,
  memberCount: row._count.members,
})

/** Groupes locaux et leurs membres. Retirer un groupe ou un membre peut retirer des administrateurs : ces écritures sont gardées. */
@Injectable()
export class GroupRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthzRepo,
  ) {}

  async list(): Promise<GroupRecord[]> {
    const rows = await this.prisma.group.findMany({
      select: SELECTION,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })

    return rows.map(toRecord)
  }

  /** Groupes dont le nom contient le texte, au plus `limit`, par nom. */
  async search(text: string, limit: number): Promise<GroupRecord[]> {
    const rows = await this.prisma.group.findMany({
      where: { name: { contains: text, mode: 'insensitive' } },
      select: SELECTION,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    })

    return rows.map(toRecord)
  }

  async find(id: string): Promise<GroupRecord | null> {
    const row = await this.prisma.group.findUnique({ where: { id }, select: SELECTION })

    return row === null ? null : toRecord(row)
  }

  async members(groupId: string): Promise<GroupMemberRecord[]> {
    const rows = await this.prisma.groupMember.findMany({
      where: { groupId },
      select: { user: { select: { ...USER_REF_SELECT, email: true, status: true } } },
    })

    return rows
      .map(({ user }) => ({
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        status: user.status,
        avatar: toUserRef(user).avatar,
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  }

  /** `null` quand le nom est déjà pris. */
  async create(name: string): Promise<GroupRecord | null> {
    try {
      return toRecord(await this.prisma.group.create({ data: { name }, select: SELECTION }))
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  async rename(id: string, name: string): Promise<'changed' | 'not_found' | 'name_taken'> {
    try {
      const result = await this.prisma.group.updateMany({ where: { id }, data: { name } })

      return result.count === 0 ? 'not_found' : 'changed'
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'name_taken'
      }
      throw error
    }
  }

  /** Supprime le groupe et, avec lui, ses accords ; refusé quand cela retirerait le dernier administrateur. */
  async delete(id: string): Promise<Exclude<GroupChange, 'name_taken'>> {
    const result = await this.authz.withLastHolderGuard(
      { instance: true, projects: true, spaces: true },
      async (tx) => (await tx.group.deleteMany({ where: { id } })).count,
    )
    if (result === LAST_HOLDER) {
      return 'last_holder'
    }

    return result === 0 ? 'not_found' : 'changed'
  }

  /** Ajoute un compte au groupe ; `false` quand il en est déjà membre. */
  async addMember(groupId: string, userId: string): Promise<boolean> {
    const result = await this.prisma.groupMember.createMany({
      data: [{ groupId, userId }],
      skipDuplicates: true,
    })

    return result.count > 0
  }

  /** Retire un membre ; refusé quand le groupe porte le dernier administrateur de l'instance, d'un projet ou d'un espace. */
  async removeMember(groupId: string, userId: string): Promise<Exclude<GroupChange, 'name_taken'>> {
    const result = await this.authz.withLastHolderGuard(
      { instance: true, projects: true, spaces: true },
      async (tx) => (await tx.groupMember.deleteMany({ where: { groupId, userId } })).count,
    )
    if (result === LAST_HOLDER) {
      return 'last_holder'
    }

    return result === 0 ? 'not_found' : 'changed'
  }
}
