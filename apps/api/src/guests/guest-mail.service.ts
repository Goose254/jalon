// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { isLanguage } from '@jalon/shared'
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { guestRenderOptions, guestTicketDocument } from './guest-document.js'
import { GUEST_WEB_ROOT, guestTicketPath } from './guest-paths.js'
import { GuestRecipientRepo } from './guest-recipient.repo.js'
import type { GuestRecipient } from './guest-recipient.repo.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'
import { MailService } from '../mail/mail.service.js'
import {
  guestAttachedMail,
  guestCommentMail,
  guestSharedMail,
  guestStatusMail,
} from '../mail/mail.templates.js'
import type { MailContext } from '../mail/mail.types.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

/** Le ticket tel qu'un courriel à un invité le cite : sa clé et son titre, rien d'autre. */
export type MailedIssue = { id: string; key: string; title: string }

/**
 * Courriels aux invités, dans la langue de chacun : un partage, un commentaire qu'ils peuvent lire, un changement de
 * statut. Rien d'autre ne leur est envoyé. Un invité qui a coupé ses courriels n'en reçoit aucun ; un envoi qui échoue
 * est consigné, jamais remonté.
 */
@Injectable()
export class GuestMailService implements OnModuleInit {
  private readonly logger = new Logger(GuestMailService.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly recipientRepo: GuestRecipientRepo,
    private readonly mail: MailService,
    private readonly events: DomainEvents,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  onModuleInit(): void {
    this.events.on((event) => this.onEvent(event))
  }

  /** Un élément vient d'être partagé avec l'invité. */
  async shared(
    guest: { email: string; language: string; guestMail: boolean },
    item: string,
  ): Promise<void> {
    if (!guest.guestMail) {
      return
    }
    await this.send(guest.language, (context) =>
      guestSharedMail(guest.email, item, `${this.config.APP_ORIGIN}${GUEST_WEB_ROOT}`, context),
    )
  }

  /** L'invité vient d'être rattaché à un projet ou à un espace autonome. */
  async attached(
    guest: { email: string; language: string; guestMail: boolean },
    scope: string,
  ): Promise<void> {
    if (!guest.guestMail) {
      return
    }
    await this.send(guest.language, (context) =>
      guestAttachedMail(guest.email, scope, `${this.config.APP_ORIGIN}${GUEST_WEB_ROOT}`, context),
    )
  }

  /** Un commentaire devient lisible par les invités du ticket : chacun reçoit le texte tel qu'il le voit. */
  async commentVisible(issue: MailedIssue, body: unknown, exceptGuestId?: string): Promise<void> {
    const recipients = await this.recipients(issue.id, exceptGuestId)
    for (const guest of recipients) {
      await this.send(guest.language, (context) => {
        const document = guestTicketDocument(
          body,
          guestRenderOptions(this.config.APP_ORIGIN, context.messages, issue.key),
        )
        const text = document === null ? '' : toPlainText(document as PageDocument)

        return guestCommentMail(
          guest.email,
          { key: issue.key, title: issue.title, text },
          `${this.config.APP_ORIGIN}${guestTicketPath(guest.shareId)}`,
          context,
        )
      })
    }
  }

  private async onEvent(event: DomainEvent): Promise<void> {
    if (event.name !== 'issue.transitioned') {
      return
    }
    const recipients = await this.recipients(event.issue.id)
    for (const guest of recipients) {
      await this.send(guest.language, (context) =>
        guestStatusMail(
          guest.email,
          { key: event.issue.key, title: event.issue.title, status: event.issue.status.name },
          `${this.config.APP_ORIGIN}${guestTicketPath(guest.shareId)}`,
          context,
        ),
      )
    }
  }

  /** Les invités du ticket qui veulent des courriels, tant que l'instance accepte des invités. */
  private async recipients(issueId: string, exceptGuestId?: string): Promise<GuestRecipient[]> {
    if (!(await this.guestSwitch.enabled())) {
      return []
    }

    return (await this.recipientRepo.recipientsOf(issueId, new Date())).filter(
      (guest) => guest.guestMail && guest.id !== exceptGuestId,
    )
  }

  private async send(
    language: string,
    build: (context: MailContext) => ReturnType<typeof guestSharedMail>,
  ): Promise<void> {
    try {
      const context = await this.mail.context({ language: isLanguage(language) ? language : null })
      await this.mail.send(build(context))
    } catch (error) {
      this.logger.error(
        `Courriel à un invité impossible : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }
}
