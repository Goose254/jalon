// -- Imports bibliothèques --
import { GUEST_ITEMS_MAX } from '@jalon/shared'
import type { GuestShareLevel, IssuePriority, IssueStatusCategory } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SCOPE_CHECK_SELECT, liveShareWhere, stillInScope } from './guest-live.repo.js'
import { PrismaService } from '../database/prisma.service.js'

/** Un élément partagé, tel que la liste de l'invité le lit. */
export type GuestItemRow = {
  shareId: string
  level: GuestShareLevel
  ticket: { projectKey: string; number: number; title: string; updatedAt: Date } | null
  page: { title: string; updatedAt: Date } | null
  scopeName: string
}

/** Un ticket partagé : les seules colonnes que la projection peut servir. */
export type GuestTicketRow = {
  shareId: string
  level: GuestShareLevel
  issueId: string
  projectKey: string
  number: number
  title: string
  description: unknown
  typeName: string
  statusName: string
  statusCategory: IssueStatusCategory
  priority: IssuePriority
  dueDate: Date | null
  createdAt: Date
  updatedAt: Date
  projectName: string
  assigneeName: string | null
}

export type GuestPageRow = {
  shareId: string
  pageId: string
  title: string
  content: unknown
  updatedAt: Date
  spaceName: string
}

export type GuestFileRow = {
  id: string
  fileName: string
  contentType: string
  size: number
  storageKey: string
}

/**
 * Lectures de la surface invitée. Chaque requête part d'un partage de l'appelant (`guestId`) et exige qu'il soit vivant
 * (`liveShareWhere`, puis `stillInScope`) : un identifiant inconnu, d'un autre invité, révoqué, échu ou caché donne
 * `null`, que la route rend en 404. Les sélections sont des listes fermées : rien d'autre ne sort de la base.
 */
@Injectable()
export class GuestReadRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les partages vivants de l'invité, les plus récents d'abord, bornés. */
  async items(guestId: string, now: Date): Promise<GuestItemRow[]> {
    const rows = await this.prisma.guestShare.findMany({
      where: { guestId, ...liveShareWhere(now) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: GUEST_ITEMS_MAX,
      select: {
        id: true,
        level: true,
        ...SCOPE_CHECK_SELECT,
        issue: {
          select: {
            projectId: true,
            number: true,
            title: true,
            updatedAt: true,
            project: { select: { key: true, name: true } },
          },
        },
        page: {
          select: {
            spaceId: true,
            title: true,
            updatedAt: true,
            space: { select: { name: true } },
          },
        },
      },
    })

    return rows.filter(stillInScope).map((row) => ({
      shareId: row.id,
      level: row.level,
      ticket:
        row.issue === null
          ? null
          : {
              projectKey: row.issue.project.key,
              number: row.issue.number,
              title: row.issue.title,
              updatedAt: row.issue.updatedAt,
            },
      page: row.page === null ? null : { title: row.page.title, updatedAt: row.page.updatedAt },
      scopeName: row.issue?.project.name ?? row.page?.space.name ?? '',
    }))
  }

  async ticket(guestId: string, shareId: string, now: Date): Promise<GuestTicketRow | null> {
    const row = await this.prisma.guestShare.findFirst({
      where: { id: shareId, guestId, issueId: { not: null }, ...liveShareWhere(now) },
      select: {
        id: true,
        level: true,
        ...SCOPE_CHECK_SELECT,
        issue: {
          select: {
            id: true,
            projectId: true,
            number: true,
            title: true,
            description: true,
            priority: true,
            dueDate: true,
            createdAt: true,
            updatedAt: true,
            type: { select: { name: true } },
            status: { select: { name: true, category: true } },
            project: { select: { key: true, name: true } },
            assignee: { select: { displayName: true } },
          },
        },
      },
    })
    if (row === null || row.issue === null || !stillInScope(row)) {
      return null
    }
    const { issue } = row

    return {
      shareId: row.id,
      level: row.level,
      issueId: issue.id,
      projectKey: issue.project.key,
      number: issue.number,
      title: issue.title,
      description: issue.description,
      typeName: issue.type.name,
      statusName: issue.status.name,
      statusCategory: issue.status.category,
      priority: issue.priority,
      dueDate: issue.dueDate,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt,
      projectName: issue.project.name,
      assigneeName: issue.assignee?.displayName ?? null,
    }
  }

  async page(guestId: string, shareId: string, now: Date): Promise<GuestPageRow | null> {
    const row = await this.prisma.guestShare.findFirst({
      where: { id: shareId, guestId, pageId: { not: null }, ...liveShareWhere(now) },
      select: {
        id: true,
        ...SCOPE_CHECK_SELECT,
        page: {
          select: {
            id: true,
            spaceId: true,
            title: true,
            contentJson: true,
            updatedAt: true,
            space: { select: { name: true } },
          },
        },
      },
    })
    if (row === null || row.page === null || !stillInScope(row)) {
      return null
    }

    return {
      shareId: row.id,
      pageId: row.page.id,
      title: row.page.title,
      content: row.page.contentJson,
      updatedAt: row.page.updatedAt,
      spaceName: row.page.space.name,
    }
  }

  /**
   * Un fichier de la page partagée, s'il lui appartient ; la vérification qu'il figure dans son contenu revient au
   * service, qui lit ce contenu par `page`.
   */
  async pageFile(
    guestId: string,
    shareId: string,
    fileId: string,
    now: Date,
  ): Promise<GuestFileRow | null> {
    const page = await this.page(guestId, shareId, now)

    return page === null
      ? null
      : this.prisma.pageAttachment.findFirst({
          where: { id: fileId, pageId: page.pageId },
          select: { id: true, fileName: true, contentType: true, size: true, storageKey: true },
        })
  }

  /** Ce qu'une notification aux membres cite du ticket que l'invité commente, déjà vérifié par `ticket`. */
  notifiedIssue(issueId: string): Promise<{ id: string; title: string; projectId: string } | null> {
    return this.prisma.issue.findUnique({
      where: { id: issueId },
      select: { id: true, title: true, projectId: true },
    })
  }

  /**
   * Note les partages de l'invité échus depuis la dernière lecture et renvoie leurs identifiants : chacun n'est audité
   * qu'une fois, à la première lecture qui le trouve échu.
   */
  async noteExpired(guestId: string, now: Date): Promise<string[]> {
    const rows = await this.prisma.guestShare.updateManyAndReturn({
      where: { guestId, revokedAt: null, expiryRecordedAt: null, expiresAt: { lte: now } },
      data: { expiryRecordedAt: now },
      select: { id: true },
    })

    return rows.map((row) => row.id)
  }
}
