// -- Imports bibliothèques --
import type { GuestShareLevel } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SCOPE_CHECK_SELECT, liveShareWhere, stillInScope } from './guest-live.repo.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/** Une portée d'invités : un projet (ses tickets et les pages de sa base) ou un espace autonome. */
export type GuestScopeRef =
  { kind: 'project'; projectId: string } | { kind: 'space'; spaceId: string }

/** L'élément d'un partage, avec la portée qu'il a au moment du partage. */
export type GuestTarget =
  | { kind: 'issue'; issueId: string; projectId: string }
  | { kind: 'page'; pageId: string; spaceId: string }

export type ShareRow = {
  id: string
  guestId: string
  guestName: string
  level: GuestShareLevel
  expiresAt: Date | null
  createdAt: Date
  live: boolean
  target: {
    kind: 'ticket' | 'page'
    key: string | null
    number: number | null
    pageId: string | null
  }
  title: string
  scopeName: string
}

export type ScopeGuestRow = {
  id: string
  displayName: string
  email: string
  status: 'invited' | 'active' | 'deactivated'
  shares: ShareRow[]
}

/** Ce qu'il faut savoir d'une page avant de la partager : sa portée et ce qui l'empêche d'être partagée. */
export type PageTargetRow = {
  pageId: string
  spaceId: string
  projectId: string | null
  title: string
  isPage: boolean
  archived: boolean
  restricted: boolean
}

/** Sélection d'un partage pour les listes des membres et de l'administration. */
export const SHARE_SELECT = {
  id: true,
  guestId: true,
  level: true,
  expiresAt: true,
  createdAt: true,
  ...SCOPE_CHECK_SELECT,
  guest: { select: { displayName: true } },
  issue: {
    select: {
      projectId: true,
      number: true,
      title: true,
      project: { select: { key: true, name: true } },
    },
  },
  page: { select: { id: true, spaceId: true, title: true, space: { select: { name: true } } } },
} as const

type SelectedShare = Prisma.GuestShareGetPayload<{ select: typeof SHARE_SELECT }>

/** Condition Prisma des partages d'une portée : les tickets d'un projet et les pages de sa base, ou un espace. */
const sharesOfScope = (scope: GuestScopeRef): Prisma.GuestShareWhereInput =>
  scope.kind === 'project'
    ? { OR: [{ projectId: scope.projectId }, { space: { projectId: scope.projectId } }] }
    : { spaceId: scope.spaceId }

const scopeKey = (scope: GuestScopeRef): Prisma.GuestScopeWhereInput =>
  scope.kind === 'project' ? { projectId: scope.projectId } : { spaceId: scope.spaceId }

const targetWhere = (target: GuestTarget): Prisma.GuestShareWhereInput =>
  target.kind === 'issue' ? { issueId: target.issueId } : { pageId: target.pageId }

/**
 * Invités vus du côté des membres : les portées où un invité est connu, les interrupteurs, les partages d'un élément.
 * Les routes qui y mènent exigent `project.guests.manage` sur la portée (ou la lecture de l'élément, pour le nombre de
 * partages) ; aucune lecture d'ici ne sert un invité.
 */
@Injectable()
export class GuestScopeRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** L'interrupteur de la portée ; `null` pour un projet inconnu ou un espace qui n'est pas autonome. */
  async switchOf(scope: GuestScopeRef): Promise<boolean | null> {
    if (scope.kind === 'project') {
      const project = await this.prisma.project.findUnique({
        where: { id: scope.projectId },
        select: { guestsEnabled: true },
      })

      return project?.guestsEnabled ?? null
    }
    const space = await this.prisma.space.findFirst({
      where: { id: scope.spaceId, projectId: null },
      select: { guestsEnabled: true },
    })

    return space?.guestsEnabled ?? null
  }

  async setSwitch(scope: GuestScopeRef, enabled: boolean): Promise<boolean> {
    const result =
      scope.kind === 'project'
        ? await this.prisma.project.updateMany({
            where: { id: scope.projectId },
            data: { guestsEnabled: enabled },
          })
        : await this.prisma.space.updateMany({
            where: { id: scope.spaceId, projectId: null },
            data: { guestsEnabled: enabled },
          })

    return result.count === 1
  }

  /**
   * Les invités rattachés à la portée, chacun avec ses partages non révoqués qui y vivent. Rien d'autre du compte ne
   * sort ici : ni sa dernière connexion, ni ses autres portées.
   */
  async scopeGuests(scope: GuestScopeRef, now: Date): Promise<ScopeGuestRow[]> {
    const rows = await this.prisma.guestScope.findMany({
      where: scopeKey(scope),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        guest: {
          select: {
            id: true,
            displayName: true,
            email: true,
            status: true,
            guestShares: {
              where: { revokedAt: null, ...sharesOfScope(scope) },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              select: SHARE_SELECT,
            },
          },
        },
      },
    })

    return rows.map(({ guest }) => ({
      id: guest.id,
      displayName: guest.displayName,
      email: guest.email,
      status: guest.status,
      shares: guest.guestShares.map((share) => toShareRow(share, now)),
    }))
  }

  countScopeGuests(scope: GuestScopeRef): Promise<number> {
    return this.prisma.guestScope.count({ where: scopeKey(scope) })
  }

  async isScopeGuest(guestId: string, scope: GuestScopeRef): Promise<boolean> {
    return (await this.prisma.guestScope.count({ where: { guestId, ...scopeKey(scope) } })) > 0
  }

  /** Rend l'invité connu de la portée ; sans effet s'il l'est déjà. */
  async addGuest(guestId: string, scope: GuestScopeRef, invitedById: string): Promise<void> {
    await this.prisma.guestScope.createMany({
      data: [
        {
          guestId,
          invitedById,
          ...(scope.kind === 'project'
            ? { projectId: scope.projectId }
            : { spaceId: scope.spaceId }),
        },
      ],
      skipDuplicates: true,
    })
  }

  /**
   * Retire l'invité de la portée et révoque d'un bloc tous ses partages qui y vivent ; renvoie les partages révoqués,
   * ou `null` quand il n'en était pas.
   */
  removeGuest(guestId: string, scope: GuestScopeRef, now: Date): Promise<string[] | null> {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.guestScope.deleteMany({ where: { guestId, ...scopeKey(scope) } })
      if (removed.count === 0) {
        return null
      }
      const revoked = await tx.guestShare.updateManyAndReturn({
        where: { guestId, revokedAt: null, ...sharesOfScope(scope) },
        data: { revokedAt: now },
        select: { id: true },
      })

      return revoked.map((row) => row.id)
    })
  }

  /** Les partages non révoqués de l'élément, chacun dit vivant ou non. */
  async targetShares(target: GuestTarget, now: Date): Promise<ShareRow[]> {
    const rows = await this.prisma.guestShare.findMany({
      where: { revokedAt: null, ...targetWhere(target) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: SHARE_SELECT,
    })

    return rows.map((row) => toShareRow(row, now))
  }

  /** Nombre de partages vivants de l'élément : ce que la bannière « Visible par n invité(s) » affiche. */
  async liveCount(target: GuestTarget, now: Date): Promise<number> {
    const rows = await this.prisma.guestShare.findMany({
      where: { ...targetWhere(target), ...liveShareWhere(now) },
      select: SCOPE_CHECK_SELECT,
    })

    return rows.filter(stillInScope).length
  }

  /** Partages non révoqués de l'invité, toutes portées confondues : la borne par invité les compte. */
  countGuestShares(guestId: string): Promise<number> {
    return this.prisma.guestShare.count({ where: { guestId, revokedAt: null } })
  }

  /**
   * Partage l'élément avec l'invité, ou remplace le partage qui existe déjà (révoqué compris) : niveau, échéance et
   * auteur sont ceux de la demande. Renvoie l'identifiant du partage.
   */
  async upsertShare(input: {
    guestId: string
    target: GuestTarget
    level: GuestShareLevel
    expiresAt: Date | null
    createdById: string
  }): Promise<string> {
    const scope =
      input.target.kind === 'issue'
        ? { issueId: input.target.issueId, projectId: input.target.projectId, spaceId: null }
        : { pageId: input.target.pageId, spaceId: input.target.spaceId, projectId: null }
    const values = {
      level: input.level,
      expiresAt: input.expiresAt,
      createdById: input.createdById,
      revokedAt: null,
      expiryRecordedAt: null,
      ...scope,
    }
    const row =
      input.target.kind === 'issue'
        ? await this.prisma.guestShare.upsert({
            where: { guestId_issueId: { guestId: input.guestId, issueId: input.target.issueId } },
            create: { guestId: input.guestId, ...values },
            update: values,
            select: { id: true },
          })
        : await this.prisma.guestShare.upsert({
            where: { guestId_pageId: { guestId: input.guestId, pageId: input.target.pageId } },
            create: { guestId: input.guestId, ...values },
            update: values,
            select: { id: true },
          })

    return row.id
  }

  /** Révoque le partage de cet élément ; faux s'il n'existe pas ou l'était déjà. */
  async revokeShare(shareId: string, target: GuestTarget, now: Date): Promise<boolean> {
    const result = await this.prisma.guestShare.updateMany({
      where: { id: shareId, revokedAt: null, ...targetWhere(target) },
      data: { revokedAt: now },
    })

    return result.count === 1
  }

  /** L'invité d'un partage de cet élément, ou `null`. */
  async shareGuest(shareId: string, target: GuestTarget): Promise<string | null> {
    const row = await this.prisma.guestShare.findFirst({
      where: { id: shareId, ...targetWhere(target) },
      select: { guestId: true },
    })

    return row?.guestId ?? null
  }

  /** La page et sa portée ; `null` pour une page inconnue. */
  async pageTarget(pageId: string): Promise<PageTargetRow | null> {
    const row = await this.prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        spaceId: true,
        title: true,
        kind: true,
        archivedAt: true,
        viewRestrictors: true,
        space: { select: { projectId: true } },
      },
    })

    return row === null
      ? null
      : {
          pageId: row.id,
          spaceId: row.spaceId,
          projectId: row.space.projectId,
          title: row.title,
          isPage: row.kind === 'page',
          archived: row.archivedAt !== null,
          restricted: row.viewRestrictors.length > 0,
        }
  }

  /** L'état d'un compte invité ; `null` pour un compte inconnu ou qui n'est pas un invité. */
  async guestOf(guestId: string): Promise<{
    status: 'invited' | 'active' | 'deactivated'
    email: string
    language: string
    guestMail: boolean
  } | null> {
    return this.prisma.user.findFirst({
      where: { id: guestId, kind: 'guest' },
      select: { status: true, email: true, language: true, guestMail: true },
    })
  }

  /** Les invités connus de la portée qu'un partage peut viser : tous sauf les désactivés. */
  candidates(scope: GuestScopeRef): Promise<{ id: string; displayName: string }[]> {
    return this.prisma.user.findMany({
      where: {
        kind: 'guest',
        status: { not: 'deactivated' },
        guestScopes: { some: scopeKey(scope) },
      },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      select: { id: true, displayName: true },
    })
  }
}

/** Vivant au sens de l'échéance et de la portée ; les interrupteurs comptent au moment de la lecture par l'invité. */
export const toShareRow = (row: SelectedShare, now: Date): ShareRow => ({
  id: row.id,
  guestId: row.guestId,
  guestName: row.guest.displayName,
  level: row.level,
  expiresAt: row.expiresAt,
  createdAt: row.createdAt,
  live: (row.expiresAt === null || row.expiresAt > now) && stillInScope(row),
  target:
    row.issue === null
      ? { kind: 'page', key: null, number: null, pageId: row.page?.id ?? null }
      : {
          kind: 'ticket',
          key: `${row.issue.project.key}-${row.issue.number}`,
          number: row.issue.number,
          pageId: null,
        },
  title: row.issue?.title ?? row.page?.title ?? '',
  scopeName: row.issue?.project.name ?? row.page?.space.name ?? '',
})
