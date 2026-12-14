// -- Imports bibliothèques --
import { DIGEST_HOUR, isLanguage } from '@jalon/shared'
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { NotificationDigestRepo } from './notification-digest.repo.js'
import type { DigestPerson, DigestRow } from './notification-digest.types.js'
import { AuthzService } from '../authz/authz.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { fill } from '../i18n/messages.js'
import { MailService } from '../mail/mail.service.js'
import { digestMail } from '../mail/mail.templates.js'
import type { DigestLine } from '../mail/mail.templates.js'
import type { MailContext } from '../mail/mail.types.js'
import { SettingsService } from '../settings/settings.service.js'

const HOUR_MS = 60 * 60 * 1000
/** Un résumé par jour : un second ne part pas avant ce délai, quelle que soit la fréquence des passages. */
const MIN_GAP_MS = 20 * HOUR_MS

/** Heure locale (0 à 23) d'un instant dans un fuseau. */
const localHour = (at: Date, timeZone: string): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(at),
  )

/**
 * Résumé quotidien : un courriel par personne qui l'a choisi, à l'heure de l'instance, qui liste ce qui s'est passé
 * depuis le précédent. La lisibilité est revérifiée à l'envoi : un ticket ou une page que la personne ne lit plus
 * n'y figure pas. Rien ne part quand il ne reste rien à dire.
 */
@Injectable()
export class NotificationDigestService {
  private readonly logger = new Logger(NotificationDigestService.name)

  constructor(
    private readonly repo: NotificationDigestRepo,
    private readonly authz: AuthzService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  /** Envoie les résumés dus à `now` ; rend leur nombre. Hors de l'heure du résumé, ne fait rien. */
  async sendDue(now: Date): Promise<number> {
    const timeZone = (await this.settings.value('instance.timezone')) ?? 'Europe/Paris'
    if (localHour(now, timeZone) !== DIGEST_HOUR) {
      return 0
    }
    let sent = 0
    for (const person of await this.repo.duePeople(new Date(now.getTime() - MIN_GAP_MS))) {
      if (await this.sendTo(person, now)) {
        sent += 1
      }
    }

    return sent
  }

  private async sendTo(person: DigestPerson, now: Date): Promise<boolean> {
    const rows = await this.repo.pendingRows(person.id)
    const visible = await this.visible(person.id, rows)
    if (visible.length === 0) {
      await this.repo.settle(person.id, rows, null)

      return false
    }
    const context = await this.mail.context({
      timeZone: person.timeZone,
      dateFormat: person.dateFormat as 'long' | 'medium' | 'short' | null,
      language: isLanguage(person.language) ? person.language : null,
    })
    const delivered = await this.mail.send(
      digestMail(person.email, this.lines(visible, context), context),
    )
    if (!delivered) {
      this.logger.warn('Résumé quotidien non envoyé : il sera retenté.')

      return false
    }
    await this.repo.settle(person.id, rows, now)

    return true
  }

  /** Les événements dont la cible reste lisible pour la personne à cet instant. */
  private async visible(userId: string, rows: readonly DigestRow[]): Promise<DigestRow[]> {
    const projects = new Set(await this.authz.readableProjectIds({ userId }))
    const kept: DigestRow[] = []
    for (const row of rows) {
      const readable =
        row.source === 'issue'
          ? projects.has(row.projectId)
          : (await this.authz.pageKeys({ userId }, { pageId: row.pageId }))?.has('page.read') ===
            true
      if (readable) {
        kept.push(row)
      }
    }

    return kept
  }

  private lines(rows: readonly DigestRow[], context: MailContext): DigestLine[] {
    return rows.map((row) => {
      const { digest } = context.messages
      const actor = row.actorName === null ? '' : `${row.actorName} `
      const target =
        row.source === 'issue'
          ? fill(digest.issue, { key: row.issueKey, title: row.title })
          : row.title
      const link =
        row.source === 'issue'
          ? `${this.config.APP_ORIGIN}/projets/${row.projectId}/tickets/${row.number}`
          : `${this.config.APP_ORIGIN}/espaces/${row.spaceKey}/pages/${row.pageId}`

      return {
        text: fill(digest.line, {
          date: context.formatDate(row.createdAt),
          actor,
          action: digest.actions[row.kind],
          target,
        }),
        link,
      }
    })
  }
}
