// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { NotificationPreferenceService } from './notification-preference.service.js'
import { NotificationRepo } from './notification.repo.js'
import { PageNotificationRepo } from './page-notification.repo.js'
import type {
  NotifiedPage,
  PageNotificationPage,
  PageRecipient,
} from './page-notification.types.js'
import { decodeCursor, encodeCursor } from '../audit/audit-cursor.js'
import { AuthzService } from '../authz/authz.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { MailService } from '../mail/mail.service.js'
import { pageMentionedMail } from '../mail/mail.templates.js'

/**
 * Mentions dans les commentaires de page : qui est prévenu, la lecture par leur destinataire et le courriel. Seul un
 * compte qui peut lire la page est prévenu ; une mention d'un autre ne prévient personne.
 */
@Injectable()
export class PageNotificationService {
  private readonly logger = new Logger(PageNotificationService.name)

  constructor(
    private readonly repo: PageNotificationRepo,
    private readonly accounts: NotificationRepo,
    private readonly authz: AuthzService,
    private readonly mail: MailService,
    private readonly preferences: NotificationPreferenceService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  /**
   * Les personnes mentionnées qui lisent la page, sans l'auteur du commentaire ni les comptes de service, avec ce
   * qu'elles veulent en recevoir ; qui ne veut rien n'y figure pas.
   */
  async recipients(
    pageId: string,
    actorId: string,
    mentioned: readonly string[],
  ): Promise<PageRecipient[]> {
    const persons = await this.accounts.personIdsAmong(mentioned)
    const readers = await Promise.all(
      mentioned
        .filter((userId) => userId !== actorId && persons.has(userId))
        .map(async (userId) =>
          (await this.authz.pageKeys({ userId }, { pageId }))?.has('page.read') === true
            ? userId
            : null,
        ),
    )
    const readerIds = readers.filter((userId): userId is string => userId !== null)
    const deliveries = await this.preferences.deliveries(readerIds, 'page_mentioned')

    return readerIds.flatMap((userId) => {
      const delivery = deliveries.get(userId)

      return delivery === undefined || (!delivery.inApp && delivery.email === 'none')
        ? []
        : [{ userId, ...delivery }]
    })
  }

  /** Envoie le courriel de mention à ceux qui le veulent tout de suite, une fois la transaction validée. Ne lève jamais. */
  async deliver(recipients: readonly PageRecipient[], page: NotifiedPage): Promise<void> {
    const immediate = recipients.filter(({ email }) => email === 'now')
    if (immediate.length === 0) {
      return
    }
    try {
      const targets = await this.accounts.mailTargets(immediate.map(({ userId }) => userId))
      const link = `${this.config.APP_ORIGIN}/espaces/${page.spaceKey}/pages/${page.id}`
      const preferencesUrl = `${this.config.APP_ORIGIN}/compte/notifications`
      for (const target of targets) {
        await this.mail.send(pageMentionedMail(target.email, page.title, link, preferencesUrl))
      }
    } catch (error) {
      this.logger.error(
        `Courriels de mention de page impossibles : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }

  async list(
    userId: string,
    options: { unread: boolean; cursor: string | undefined; limit: number },
  ): Promise<PageNotificationPage | null> {
    const after = options.cursor === undefined ? undefined : decodeCursor(options.cursor)
    if (after === null) {
      return null
    }
    const scope = await this.authz.readableSpaceScope({ userId })
    const rows = await this.repo.list(userId, scope, {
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
      unreadCount: await this.repo.countUnread(userId, scope),
    }
  }

  markRead(userId: string, id: string): Promise<boolean> {
    return this.repo.markRead(userId, id)
  }

  markAllRead(userId: string): Promise<number> {
    return this.repo.markAllRead(userId)
  }
}
