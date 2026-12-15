// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { NotificationPreferenceService } from './notification-preference.service.js'
import { NotificationRepo } from './notification.repo.js'
import { EMPTY_PLAN } from './notification.types.js'
import type {
  Delivery,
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
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'
import { InboundKeyService } from '../inbound-mail/inbound-key.service.js'
import { MailService } from '../mail/mail.service.js'
import {
  assignedMail,
  automationMail,
  commentedMail,
  mentionedMail,
  statusChangedMail,
} from '../mail/mail.templates.js'
import type { MailContent, MailContext } from '../mail/mail.types.js'

/** Combien de temps une notification lue est gardée, en jours. */
export const READ_RETENTION_DAYS = 90

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Notifications : les destinataires d'un événement, la lecture par leur propriétaire et l'envoi des deux courriels.
 * Un destinataire est une personne (jamais un compte de service), n'est jamais l'auteur de l'événement et lit le projet au moment où l'événement est décidé.
 */
@Injectable()
export class NotificationService implements OnModuleInit {
  private readonly logger = new Logger(NotificationService.name)

  constructor(
    private readonly repo: NotificationRepo,
    private readonly authz: AuthzService,
    private readonly mail: MailService,
    private readonly preferences: NotificationPreferenceService,
    private readonly events: DomainEvents,
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly inbound: InboundKeyService,
  ) {}

  /** Les changements de statut n'envoient leurs courriels qu'une fois écrits : ils passent par le canal des changements. */
  onModuleInit(): void {
    this.events.on((event) => this.mailStatusChange(event))
  }

  /**
   * Le ticket vient d'être attribué à `assigneeId` : une notification pour lui, sauf s'il s'attribue lui-même. `actorId`
   * est nul pour une règle d'automatisation.
   */
  forAssignment(
    projectId: string,
    actorId: string | null,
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
   * Une règle d'automatisation signale le ticket à `userId` : une notification sans auteur, qui nomme la règle ; la
   * personne doit lire le projet et la préférence `automation` décide du canal.
   */
  async forRule(
    projectId: string,
    userId: string,
    rule: { id: string; name: string },
  ): Promise<NotificationPlan> {
    const plan = await this.plan(projectId, null, [[userId, 'automation']])

    return plan.recipients.length === 0 ? plan : { ...plan, source: { system: 'automation', rule } }
  }

  /** Écrit les notifications du plan pour le ticket, hors de toute autre écriture, puis envoie les courriels immédiats. */
  async notify(plan: NotificationPlan, issue: NotifiedIssue): Promise<void> {
    if (plan.recipients.length === 0) {
      return
    }
    await this.repo.insert(issue.id, plan)
    await this.deliver(plan, issue)
  }

  /**
   * Envoie les courriels immédiats du plan, une fois la transaction validée ; ceux d'une personne qui préfère le résumé
   * quotidien partent avec lui. Ne lève jamais : un échec est consigné.
   */
  async deliver(plan: NotificationPlan, issue: NotifiedIssue): Promise<void> {
    const mailed = plan.recipients.filter(({ email }) => email === 'now')
    if (mailed.length === 0) {
      return
    }
    try {
      const targets = await this.repo.mailTargets(mailed.map(({ userId }) => userId))
      const link = `${this.config.APP_ORIGIN}/projets/${issue.projectId}/tickets/${issue.number}`
      const build: Record<NotificationKind, (to: string, context: MailContext) => MailContent> = {
        assigned: (to, context) => assignedMail(to, issue.key, issue.title, link, context),
        mentioned: (to, context) => mentionedMail(to, issue.key, issue.title, link, context),
        comment: (to, context) => commentedMail(to, issue.key, issue.title, link, context),
        status_changed: (to, context) =>
          statusChangedMail(to, issue.key, issue.title, link, context),
        automation: (to, context) =>
          automationMail(
            to,
            issue.key,
            issue.title,
            plan.source?.system === 'automation' ? plan.source.rule.name : '',
            link,
            context,
          ),
      }
      for (const { userId, kind } of mailed) {
        const target = targets.find((candidate) => candidate.id === userId)
        if (target !== undefined) {
          const context = await this.mail.context({ language: target.language })
          const replyTo = await this.inbound.replyTo(userId, issue.id)
          await this.mail.send({
            ...build[kind](target.email, context),
            ...(replyTo === undefined ? {} : { replyTo }),
          })
        }
      }
    } catch (error) {
      this.logger.error(
        `Courriels de notification impossibles : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }

  /** Courriel de changement de statut, pour ceux qui observent le ticket et le veulent tout de suite. */
  private async mailStatusChange(event: DomainEvent): Promise<void> {
    if (event.name !== 'issue.transitioned') {
      return
    }
    const plan = await this.forStatusChange(
      event.projectId,
      event.issue.id,
      event.actor?.id ?? null,
    )
    await this.deliver(plan, {
      id: event.issue.id,
      key: event.issue.key,
      title: event.issue.title,
      projectId: event.projectId,
      number: event.issue.number,
    })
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

  /**
   * Une notification par compte : la première raison de la liste l'emporte ; l'auteur, qui ne lit pas le projet et qui
   * ne veut ni la voir ni la recevoir par courriel sont écartés. Les préférences passent en dernier : elles ne
   * font que retirer des destinataires que la lecture du projet a déjà admis.
   */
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
    const readerIds = readers.filter((userId): userId is string => userId !== null)
    const deliveries = new Map<string, Delivery>()
    for (const kind of new Set(kinds.values())) {
      const ofKind = readerIds.filter((userId) => kinds.get(userId) === kind)
      for (const [userId, delivery] of await this.preferences.deliveries(ofKind, kind)) {
        deliveries.set(userId, delivery)
      }
    }

    return {
      recipients: readerIds.flatMap((userId) => {
        const delivery = deliveries.get(userId)

        return delivery === undefined || (!delivery.inApp && delivery.email === 'none')
          ? []
          : [{ userId, kind: kinds.get(userId) as NotificationKind, ...delivery }]
      }),
    }
  }
}
