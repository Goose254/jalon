// -- Imports bibliothèques --
import type { MailTestResult } from '@jalon/shared'
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { MailConfigService } from './mail-config.service.js'
import { classifyMailFailure } from './mail-failure.js'
import { MAIL_TRANSPORT } from './mail.types.js'
import type { DatePreferences, MailContent, MailContext, MailTransport } from './mail.types.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import { InboundKeyService } from '../inbound-mail/inbound-key.service.js'
import { OWN_MAIL_HEADER } from '../inbound-mail/message-filter.js'

/** Envoi de courriels : une panne ou une absence de configuration n'est jamais une erreur pour l'appelant. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name)

  constructor(
    private readonly config: MailConfigService,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    private readonly profiles: UserProfileRepo,
    private readonly keys: InboundKeyService,
  ) {}

  /** Vrai si le courriel a été remis au serveur SMTP ; faux sinon, sans lever d'erreur. */
  async send(content: MailContent): Promise<boolean> {
    const result = await this.probe(content)
    if (result === 'not_configured') {
      this.logger.warn("Aucun serveur de courrier n'est réglé : courriel non envoyé.")
    } else if (result !== 'delivered') {
      this.logger.error(`Envoi du courriel impossible : ${result}`)
    }

    return result === 'delivered'
  }

  /** Envoie et rend la classe du résultat, sans le texte d'aucune erreur ni réponse de serveur. */
  async probe(content: MailContent): Promise<MailTestResult> {
    if (this.transport.configured !== undefined && !(await this.transport.configured())) {
      return 'not_configured'
    }
    try {
      await this.transport.send({
        ...content,
        from: await this.config.sender(),
        headers: this.headersOf(content),
      })

      return 'delivered'
    } catch (error) {
      return (this.transport.classify ?? classifyMailFailure)(error)
    }
  }

  /**
   * En-têtes de tout courriel de l'instance : envoyé par une machine (RFC 3834), et marqué pour que la relève du
   * courriel entrant écarte ce qui lui en reviendrait.
   */
  private headersOf(content: MailContent): Record<string, string> {
    const tag = this.keys.ownMailTag()

    return {
      'Auto-Submitted': 'auto-generated',
      ...content.headers,
      ...(tag === null ? {} : { [OWN_MAIL_HEADER]: tag }),
    }
  }

  /** Vrai quand un serveur de courrier est réglé : sans lui, rien de ce qui passe par un courriel n'est offert. */
  async isConfigured(): Promise<boolean> {
    return this.transport.configured === undefined || (await this.transport.configured())
  }

  /** Nom de l'instance et format des dates que les courriels reprennent, ceux de la personne quand elle en a choisi. */
  context(preferences?: DatePreferences): Promise<MailContext> {
    return this.config.context(preferences)
  }

  /** Contexte d'un courriel adressé à un compte : son fuseau, son format de date et sa langue, à défaut ceux de l'instance. */
  async contextFor(userId: string | null): Promise<MailContext> {
    const preferences = userId === null ? null : await this.profiles.findPreferences(userId)

    return this.config.context(preferences ?? {})
  }
}
