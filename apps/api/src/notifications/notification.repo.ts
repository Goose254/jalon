// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE, formatIssueKey, isLanguage } from '@jalon/shared'
import type { Language } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { readNotificationSource } from './notification-source.js'
import type {
  NotificationPlan,
  NotificationSource,
  NotificationView,
} from './notification.types.js'
import type { AuditCursor } from '../audit/audit.types.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'

/**
 * Écrit les notifications d'un événement dans la transaction qui le porte. Une personne qui ne veut pas la voir dans
 * l'application mais la veut dans son résumé quotidien a une ligne masquée (`inApp` faux, déjà lue) qui ne sert qu'à lui.
 */
export const insertNotifications = async (
  tx: Prisma.TransactionClient,
  issueId: string,
  actorId: string | null,
  plan: NotificationPlan,
): Promise<void> => {
  const stored = plan.recipients.filter(({ inApp, email }) => inApp || email === 'digest')
  if (stored.length > 0) {
    const now = new Date()
    await tx.notification.createMany({
      data: stored.map(({ userId, kind, inApp, email }) => ({
        recipientId: userId,
        kind,
        issueId,
        actorId,
        inApp,
        digestPending: email === 'digest',
        ...(inApp ? {} : { readAt: now }),
        ...(plan.source === undefined ? {} : { source: plan.source }),
      })),
    })
  }
}

const sourceOf = (stored: unknown): { source?: NotificationSource } => {
  const source = readNotificationSource(stored)

  return source === undefined ? {} : { source }
}

const SELECT = {
  id: true,
  kind: true,
  source: true,
  readAt: true,
  createdAt: true,
  actor: { select: USER_REF_SELECT },
  issue: {
    select: { number: true, title: true, projectId: true, project: { select: { key: true } } },
  },
} as const

/** Notifications d'un compte et les données dont l'envoi des courriels a besoin. */
@Injectable()
export class NotificationRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les notifications d'un événement qui n'écrit rien d'autre : elles ont leur propre transaction. */
  async insert(issueId: string, plan: NotificationPlan): Promise<void> {
    await this.prisma.$transaction((tx) => insertNotifications(tx, issueId, null, plan))
  }

  /** Du plus récent au plus ancien, bornée aux tickets des projets `readable` ; `limit` lignes au plus. */
  async list(
    userId: string,
    readable: readonly string[],
    options: { unread: boolean; after: AuditCursor | undefined; limit: number },
  ): Promise<{ createdAt: Date; view: NotificationView }[]> {
    const rows = await this.prisma.notification.findMany({
      where: {
        recipientId: userId,
        inApp: true,
        issue: { projectId: { in: [...readable] } },
        ...(options.unread ? { readAt: null } : {}),
        ...(options.after === undefined
          ? {}
          : {
              OR: [
                { createdAt: { lt: options.after.createdAt } },
                { createdAt: options.after.createdAt, id: { lt: options.after.id } },
              ],
            }),
      },
      select: SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: options.limit,
    })

    return rows.map((row) => ({
      createdAt: row.createdAt,
      view: {
        id: row.id,
        kind: row.kind,
        issue: {
          key: formatIssueKey(row.issue.project.key, row.issue.number),
          title: row.issue.title,
          projectId: row.issue.projectId,
          number: row.issue.number,
        },
        actor: toUserRefOrNull(row.actor),
        ...sourceOf(row.source),
        createdAt: row.createdAt,
        read: row.readAt !== null,
      },
    }))
  }

  countUnread(userId: string, readable: readonly string[]): Promise<number> {
    return this.prisma.notification.count({
      where: {
        recipientId: userId,
        inApp: true,
        readAt: null,
        issue: { projectId: { in: [...readable] } },
      },
    })
  }

  /** `false` quand la notification n'est pas celle du compte ; lire deux fois est sans effet. */
  async markRead(userId: string, id: string): Promise<boolean> {
    const owned = await this.prisma.notification.updateMany({
      where: { id, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    })
    if (owned.count > 0) {
      return true
    }

    return (await this.prisma.notification.count({ where: { id, recipientId: userId } })) > 0
  }

  async markAllRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    })

    return result.count
  }

  /** Supprime les notifications lues avant `cutoff` ; rend leur nombre. */
  async deleteReadBefore(cutoff: Date): Promise<number> {
    const result = await this.prisma.notification.deleteMany({ where: { readAt: { lt: cutoff } } })

    return result.count
  }

  async watcherIds(issueId: string): Promise<string[]> {
    const rows = await this.prisma.issueWatcher.findMany({
      where: { issueId },
      select: { userId: true },
    })

    return rows.map((row) => row.userId)
  }

  /** Parmi ces comptes, les personnes : un compte de service ne reçoit aucune notification. */
  async personIdsAmong(userIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...userIds] }, kind: 'person' },
      select: { id: true },
    })

    return new Set(rows.map((row) => row.id))
  }

  /** Adresse des comptes actifs parmi `userIds`. */
  async mailTargets(
    userIds: readonly string[],
  ): Promise<{ id: string; email: string; language: Language }[]> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...userIds] }, status: 'active', kind: 'person' },
      select: { id: true, email: true, language: true },
    })

    return rows.map((row) => ({
      ...row,
      language: isLanguage(row.language) ? row.language : DEFAULT_LANGUAGE,
    }))
  }
}
