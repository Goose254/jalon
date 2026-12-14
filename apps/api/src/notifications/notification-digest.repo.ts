// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { DigestPerson, DigestRow } from './notification-digest.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Au plus ce nombre d'événements par résumé et par source : le reste attend le jour suivant. */
const ROWS_MAX = 200

/** Événements en attente d'un résumé quotidien et comptes qui le reçoivent. */
@Injectable()
export class NotificationDigestRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Personnes actives qui ont choisi le résumé, ont des événements en attente et n'en ont pas reçu depuis `sentBefore`. */
  async duePeople(sentBefore: Date): Promise<DigestPerson[]> {
    return this.prisma.user.findMany({
      where: {
        digestEnabled: true,
        status: 'active',
        kind: 'person',
        OR: [{ digestSentAt: null }, { digestSentAt: { lt: sentBefore } }],
        AND: [
          {
            OR: [
              { notificationsReceived: { some: { digestPending: true } } },
              { pageNotifsReceived: { some: { digestPending: true } } },
            ],
          },
        ],
      },
      select: { id: true, email: true, timeZone: true, dateFormat: true, language: true },
      orderBy: { id: 'asc' },
    })
  }

  /** Événements en attente d'une personne, du plus ancien au plus récent. */
  async pendingRows(userId: string): Promise<DigestRow[]> {
    const [issues, pages] = await Promise.all([
      this.prisma.notification.findMany({
        where: { recipientId: userId, digestPending: true },
        select: {
          id: true,
          kind: true,
          createdAt: true,
          actor: { select: { displayName: true } },
          issue: {
            select: {
              number: true,
              title: true,
              projectId: true,
              project: { select: { key: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: ROWS_MAX,
      }),
      this.prisma.pageNotification.findMany({
        where: { recipientId: userId, digestPending: true },
        select: {
          id: true,
          createdAt: true,
          actor: { select: { displayName: true } },
          page: { select: { id: true, title: true, space: { select: { key: true } } } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: ROWS_MAX,
      }),
    ])

    return [
      ...issues.map((row): DigestRow => ({
        source: 'issue',
        id: row.id,
        kind: row.kind,
        createdAt: row.createdAt,
        actorName: row.actor?.displayName ?? null,
        projectId: row.issue.projectId,
        issueKey: `${row.issue.project.key}-${row.issue.number}`,
        number: row.issue.number,
        title: row.issue.title,
      })),
      ...pages.map((row): DigestRow => ({
        source: 'page',
        id: row.id,
        kind: 'page_mentioned',
        createdAt: row.createdAt,
        actorName: row.actor?.displayName ?? null,
        pageId: row.page.id,
        spaceKey: row.page.space.key,
        title: row.page.title,
      })),
    ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  }

  /** Retire les événements du résumé ; `sentAt` date l'envoi quand un courriel est parti. */
  async settle(userId: string, rows: readonly DigestRow[], sentAt: Date | null): Promise<void> {
    const ids = (source: DigestRow['source']): string[] =>
      rows.filter((row) => row.source === source).map((row) => row.id)
    await this.prisma.$transaction([
      this.prisma.notification.updateMany({
        where: { recipientId: userId, id: { in: ids('issue') } },
        data: { digestPending: false },
      }),
      this.prisma.pageNotification.updateMany({
        where: { recipientId: userId, id: { in: ids('page') } },
        data: { digestPending: false },
      }),
      ...(sentAt === null
        ? []
        : [this.prisma.user.update({ where: { id: userId }, data: { digestSentAt: sentAt } })]),
    ])
  }
}
