// -- Imports bibliothèques --
import type { GuestScopeChoice, Language } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SHARE_SELECT, toShareRow } from './guest-scope.repo.js'
import type { GuestScopeRef, ShareRow } from './guest-scope.repo.js'
import { PrismaService } from '../database/prisma.service.js'
import type { UserStatus } from '../identity/user.types.js'

/** Le compte invité tel qu'il le voit lui-même. */
export type GuestSelfRow = {
  displayName: string
  email: string
  language: string
  guestMail: boolean
}

/** Un compte invité dans l'administration de l'instance, avec ses partages non révoqués. */
export type GuestAccountRow = {
  id: string
  displayName: string
  email: string
  status: UserStatus
  createdAt: Date
  lastSignInAt: Date | null
  scopes: GuestScopeChoice[]
  shares: ShareRow[]
}

/** Ce qu'une adresse désigne déjà : rien, un invité (et son état), ou un compte d'un autre genre. */
export type EmailOwner =
  { kind: 'none' } | { kind: 'guest'; id: string; status: UserStatus } | { kind: 'other' }

const GUEST = { kind: 'guest' } as const

/**
 * Comptes invités : le compte de l'invité connecté, et leur administration par l'instance. Toute requête vise un compte
 * de genre `guest` : une personne ou un compte de service n'est jamais lu ni modifié ici.
 */
@Injectable()
export class GuestAccountRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Le compte de l'invité appelant ; `null` s'il n'est pas un invité. */
  self(guestId: string): Promise<GuestSelfRow | null> {
    return this.prisma.user.findFirst({
      where: { id: guestId, ...GUEST },
      select: { displayName: true, email: true, language: true, guestMail: true },
    })
  }

  async updateSelf(
    guestId: string,
    change: { language?: Language; guestMail?: boolean },
  ): Promise<GuestSelfRow | null> {
    const [row] = await this.prisma.user.updateManyAndReturn({
      where: { id: guestId, ...GUEST },
      data: change,
      select: { displayName: true, email: true, language: true, guestMail: true },
    })

    return row ?? null
  }

  /** Qui porte cette adresse (en minuscules). */
  async ownerOf(email: string): Promise<EmailOwner> {
    const row = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, kind: true, status: true },
    })
    if (row === null) {
      return { kind: 'none' }
    }

    return row.kind === 'guest'
      ? { kind: 'guest', id: row.id, status: row.status }
      : { kind: 'other' }
  }

  /** Tous les comptes invités, les plus récents d'abord, avec leurs partages non révoqués. */
  async list(now: Date): Promise<GuestAccountRow[]> {
    const rows = await this.prisma.user.findMany({
      where: GUEST,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        displayName: true,
        email: true,
        status: true,
        createdAt: true,
        lastSignInAt: true,
        guestScopes: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            project: { select: { id: true, name: true } },
            space: { select: { id: true, name: true } },
          },
        },
        guestShares: {
          where: { revokedAt: null },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: SHARE_SELECT,
        },
      },
    })

    return rows.map(({ guestShares, guestScopes, ...guest }) => ({
      ...guest,
      scopes: guestScopes.flatMap(({ project, space }): GuestScopeChoice[] =>
        project !== null
          ? [{ kind: 'project' as const, ...project }]
          : space !== null
            ? [{ kind: 'space' as const, ...space }]
            : [],
      ),
      shares: guestShares.map((share) => toShareRow(share, now)),
    }))
  }

  /** Le nom d'une portée où rattacher un invité ; `null` pour un projet inconnu ou archivé, un espace non autonome. */
  async scopeName(scope: GuestScopeRef): Promise<string | null> {
    const row =
      scope.kind === 'project'
        ? await this.prisma.project.findFirst({
            where: { id: scope.projectId, archivedAt: null },
            select: { name: true },
          })
        : await this.prisma.space.findFirst({
            where: { id: scope.spaceId, projectId: null, archivedAt: null },
            select: { name: true },
          })

    return row?.name ?? null
  }

  /** Les portées où l'administration peut rattacher un invité : projets et espaces autonomes non archivés. */
  async scopeChoices(): Promise<GuestScopeChoice[]> {
    const [projects, spaces] = await Promise.all([
      this.prisma.project.findMany({
        where: { archivedAt: null },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true },
      }),
      this.prisma.space.findMany({
        where: { archivedAt: null, projectId: null },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true },
      }),
    ])

    return [
      ...projects.map((project) => ({ kind: 'project' as const, ...project })),
      ...spaces.map((space) => ({ kind: 'space' as const, ...space })),
    ]
  }

  /** Active ou désactive un invité ; faux quand il n'existe pas ou n'est pas dans l'état attendu. */
  async setStatus(guestId: string, status: 'active' | 'deactivated'): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where: { id: guestId, ...GUEST, status: status === 'active' ? 'deactivated' : 'active' },
      data: { status },
    })

    return result.count === 1
  }

  /**
   * Supprime le compte invité : ses partages et ses portées partent avec lui, ses commentaires restent, sans auteur, et
   * gardent la marque d'un commentaire d'invité. Faux quand il n'existe pas.
   */
  async remove(guestId: string): Promise<boolean> {
    const result = await this.prisma.user.deleteMany({ where: { id: guestId, ...GUEST } })

    return result.count === 1
  }
}
