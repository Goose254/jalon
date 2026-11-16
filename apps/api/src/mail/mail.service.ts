// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { MAIL_TRANSPORT } from './mail.types.js'
import type { MailContent, MailTransport } from './mail.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

/** Envoi de courriels : une panne ou une absence de configuration n'est jamais une erreur pour l'appelant. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport | null,
  ) {}

  /** Vrai si le courriel a été remis au serveur SMTP ; faux sinon, sans lever d'erreur. */
  async send(content: MailContent): Promise<boolean> {
    if (this.transport === null) {
      this.logger.warn("SMTP_URL n'est pas renseignée : courriel non envoyé.")
      return false
    }
    try {
      await this.transport.send({ ...content, from: this.config.MAIL_FROM })
      return true
    } catch (error) {
      this.logger.error(
        `Envoi du courriel impossible : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
      return false
    }
  }
}
