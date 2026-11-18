// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { NotificationRepo } from './notification.repo.js'
import { EMPTY_PLAN } from './notification.types.js'
import type {
  NotificationKind,
  NotificationPage,
  NotificationPlan,
  NotificationSource,
  NotifiedIssue,
} from './notification.types.js'
import { decodeCursor, encodeCursor } from '../audit/audit-cursor.js'
import { AuthzService } from '../authz/authz.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { MailService } from '../mail/mail.service.js'
import { assignedMail, mentionedMail } from '../mail/mail.templates.js'

/** Combien de temps une notification lue est gardée, en jours. */
export const READ_RETENTION_DAYS = 90

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Notifications : les destinataires d'un événement, la lecture par leur propriétaire et l'envoi des deux courriels.
 * Un destinataire est une personne (jamais un compte de service), n'est jamais l'auteur de l'événement et lit le projet au moment où l'événement est décidé.
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name)

  constructor(
    private readonly repo: NotificationRepo,
    private readonly authz: AuthzService,
    private readonly mail: MailService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  /** Le ticket vient d'être attribué à `assigneeId` : une notification pour lui, sauf s'il s'attribue lui-même. */
  forAssignment(
    projectId: string,
    actorId: string,
    assigneeId: string | null | undefined,
  ): Promise<NotificationPlan> {
    return this.plan(projectId, actorId, [[assigneeId ?? null, 'assigned']])
  }

  /** Un commentaire est publié : les comptes mentionnés, puis ceux qui observent le ticket. */
  async forComment(
    projectId: string,
    issueId: string,
    actorId: string,
    mentioned: readonly string[],
  ): Promise<NotificationPlan> {
    const watchers = await this.repo.watcherIds(issueId)

    return this.plan(projectId, actorId, [
      ...mentioned.map((id): [string, NotificationKind] => [id, 'mentioned']),
      ...watchers.map((id): [string, NotificationKind] => [id, 'comment']),
    ])
  }

  /** Un commentaire est modifié : seuls les comptes qu'il mentionne pour la première fois sont prévenus. */
  forMentions(
    projectId: string,
    actorId: string,
    mentioned: readonly string[],
  ): Promise<NotificationPlan> {
    return this.plan(
      projectId,
      actorId,
      mentioned.map((id): [string, NotificationKind] => [id, 'mentioned']),
    )
  }

  /** Le statut du ticket change : ceux qui l'observent. */
  async forStatusChange(
    projectId: string,
    issueId: string,
    actorId: string | null,
    source?: NotificationSource,
  ): Promise<NotificationPlan> {
    const watchers = await this.repo.watcherIds(issueId)
    const plan = await this.plan(
      projectId,
      actorId,
      watchers.map((id): [string, NotificationKind] => [id, 'status_changed']),
    )

    return source === undefined || plan.recipients.length === 0 ? plan : { ...plan, source }
  }

  /**
   * Envoie les courriels d'attribution et de mention du plan, une fois la transaction validée. Ne lève jamais : un
   * échec est consigné.
   */
  async deliver(plan: NotificationPlan, issue: NotifiedIssue): Promise<void> {
    const mailed = plan.recipients.filter(({ kind }) => kind === 'assigned' || kind === 'mentioned')
    if (mailed.length === 0) {
      return
    }
    try {
      const targets = await this.repo.mailTargets(mailed.map(({ userId }) => userId))
      const link = `${this.config.APP_ORIGIN}/projets/${issue.projectId}/tickets/${issue.number}`
      for (const { userId, kind } of mailed) {
        const target = targets.find((candidate) => candidate.id === userId)
        const wanted = kind === 'assigned' ? target?.emailOnAssignment : target?.emailOnMention
        if (target !== undefined && wanted === true) {
          const build = kind === 'assigned' ? assignedMail : mentionedMail
          await this.mail.send(build(target.email, issue.key, issue.title, link))
        }
      }
    } catch (error) {
      this.logger.error(
        `Courriels de notification impossibles : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }

  async list(
    userId: string,
    options: { unread: boolean; cursor: string | undefined; limit: number },
  ): Promise<NotificationPage | null> {
    const after = options.cursor === undefined ? undefined : decodeCursor(options.cursor)
    if (after === null) {
      return null
    }
    const readable = await this.authz.readableProjectIds({ userId })
    const rows = await this.repo.list(userId, readable, {
      unread: options.unread,
      after,
      limit: options.limit + 1,
    })
    const page = rows.slice(0, options.limit)
    const last = page.at(-1)

    return {
      notifications: page.map((row) => row.view),
      nextCursor:
        rows.length > options.limit && last !== undefined
          ? encodeCursor({ createdAt: last.createdAt, id: last.view.id })
          : null,
    }
  }

  async unreadCount(userId: string): Promise<number> {
    return this.repo.countUnread(userId, await this.authz.readableProjectIds({ userId }))
  }

  markRead(userId: string, id: string): Promise<boolean> {
    return this.repo.markRead(userId, id)
  }

  markAllRead(userId: string): Promise<number> {
    return this.repo.markAllRead(userId)
  }

  /** Supprime les notifications lues depuis plus de `READ_RETENTION_DAYS` jours ; rend leur nombre. Pour le worker. */
  pruneRead(now: Date = new Date()): Promise<number> {
    return this.repo.deleteReadBefore(new Date(now.getTime() - READ_RETENTION_DAYS * DAY_MS))
  }

  /** Une notification par compte : la première raison de la liste l'emporte ; l'auteur et qui ne lit pas le projet sont écartés. */
  private async plan(
    projectId: string,
    actorId: string | null,
    candidates: readonly [string | null, NotificationKind][],
  ): Promise<NotificationPlan> {
    const kinds = new Map<string, NotificationKind>()
    for (const [userId, kind] of candidates) {
      if (userId !== null && userId !== actorId && !kinds.has(userId)) {
        kinds.set(userId, kind)
      }
    }
    if (kinds.size === 0) {
      return EMPTY_PLAN
    }
    const persons = await this.repo.personIdsAmong([...kinds.keys()])
    const readers = await Promise.all(
      [...kinds.keys()].map(async (userId) =>
        persons.has(userId) &&
        (await this.authz.keysAt({ userId }, { projectId })).has('project.read')
          ? userId
          : null,
      ),
    )

    return {
      recipients: readers.flatMap((userId) =>
        userId === null ? [] : [{ userId, kind: kinds.get(userId) as NotificationKind }],
      ),
    }
  }
}
