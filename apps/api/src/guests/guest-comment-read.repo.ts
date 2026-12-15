// -- Imports bibliothèques --
import { GUEST_COMMENTS_MAX } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SCOPE_CHECK_SELECT, liveShareWhere, stillInScope } from './guest-live.repo.js'
import { PrismaService } from '../database/prisma.service.js'

export type GuestCommentRow = {
  id: string
  authorId: string | null
  authorName: string | null
  byGuest: boolean
  body: unknown
  createdAt: Date
}

/** Les commentaires qu'un invité lit, toujours à partir d'un partage vivant qui est le sien. */
@Injectable()
export class GuestCommentReadRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Les commentaires du ticket partagé que l'invité peut lire : les siens et ceux que l'équipe a rendus visibles (jamais
   * ceux d'un autre invité),
   * les plus récents seulement, dans l'ordre de lecture. Seul le nom de l'auteur sort ; `null` sans partage vivant.
   */
  async comments(
    guestId: string,
    shareId: string,
    now: Date,
  ): Promise<{ key: string; rows: GuestCommentRow[] } | null> {
    const issue = await this.liveIssue(guestId, shareId, now)
    if (issue === null) {
      return null
    }
    const issueId = issue.id
    const rows = await this.prisma.issueComment.findMany({
      where: {
        issueId,
        OR: [
          { byGuest: false, guestVisible: true },
          { byGuest: true, authorId: guestId },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: GUEST_COMMENTS_MAX,
      select: {
        id: true,
        authorId: true,
        byGuest: true,
        body: true,
        createdAt: true,
        author: { select: { displayName: true } },
      },
    })

    return {
      key: issue.key,
      rows: rows.reverse().map(({ author, ...row }) => ({
        ...row,
        authorName: author?.displayName ?? null,
      })),
    }
  }

  /** Le ticket d'un partage vivant de l'invité, ou `null`. */
  async liveIssue(
    guestId: string,
    shareId: string,
    now: Date,
  ): Promise<{ id: string; key: string } | null> {
    const row = await this.prisma.guestShare.findFirst({
      where: { id: shareId, guestId, issueId: { not: null }, ...liveShareWhere(now) },
      select: {
        ...SCOPE_CHECK_SELECT,
        issue: {
          select: { projectId: true, id: true, number: true, project: { select: { key: true } } },
        },
      },
    })
    if (row === null || row.issue === null || !stillInScope(row)) {
      return null
    }

    return { id: row.issue.id, key: `${row.issue.project.key}-${row.issue.number}` }
  }
}
