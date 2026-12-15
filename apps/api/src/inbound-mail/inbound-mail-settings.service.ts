// -- Imports bibliothèques --
import type {
  InboundMailSettingsInput,
  InboundMailSettingsView,
  InboundTestResult,
} from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { InboundMailRepo } from './inbound-mail.repo.js'
import { MAILBOX_OPENER, classifyMailboxFailure } from './mailbox.js'
import type { InboundMailConfig, MailboxOpener } from './mailbox.js'
import { AuditService } from '../audit/audit.service.js'
import { refuseMovedSecret } from '../settings/secret-move.js'
import { SettingsAdminService } from '../settings/settings-admin.service.js'
import type { SettingsActor } from '../settings/settings-admin.service.js'
import { SettingsService } from '../settings/settings.service.js'
import { SettingsRefusal } from '../settings/settings.types.js'
import type { SettingChange } from '../settings/settings.types.js'

/**
 * Réglages du courriel entrant : lecture de la configuration complète pour la relève, section de l'administration
 * (le mot de passe n'est jamais rendu) et essai de connexion, qui ne lit que l'état du dossier.
 */
@Injectable()
export class InboundMailSettingsService {
  constructor(
    private readonly settings: SettingsService,
    private readonly admin: SettingsAdminService,
    private readonly repo: InboundMailRepo,
    private readonly audit: AuditService,
    @Inject(MAILBOX_OPENER) private readonly open: MailboxOpener,
  ) {}

  async enabled(): Promise<boolean> {
    return (await this.settings.value('mailIn.enabled')) === true
  }

  /** La configuration de la relève ; `null` tant qu'un réglage requis manque. */
  async config(): Promise<InboundMailConfig | null> {
    const [host, user, address, authservId, password] = await Promise.all([
      this.settings.value('mailIn.host'),
      this.settings.value('mailIn.user'),
      this.settings.value('mailIn.address'),
      this.settings.value('mailIn.authservId'),
      this.settings.secretValue('mailIn.password'),
    ])
    if (
      host === undefined ||
      user === undefined ||
      address === undefined ||
      authservId === undefined ||
      password === undefined
    ) {
      return null
    }

    return {
      host,
      user,
      password,
      address,
      authservId,
      port: (await this.settings.value('mailIn.port')) ?? 993,
      security: (await this.settings.value('mailIn.security')) ?? 'tls',
      folder: (await this.settings.value('mailIn.folder')) ?? 'INBOX',
      intervalMinutes: (await this.settings.value('mailIn.intervalMinutes')) ?? 5,
      afterProcessing: (await this.settings.value('mailIn.afterProcessing')) ?? 'move',
      processedFolder: (await this.settings.value('mailIn.processedFolder')) ?? 'Jalon',
    }
  }

  async view(): Promise<InboundMailSettingsView> {
    const last = await this.repo.lastPoll()
    const view = {
      enabled: await this.admin.plain('mailIn.enabled'),
      host: await this.admin.nullable('mailIn.host'),
      port: await this.admin.plain('mailIn.port'),
      security: await this.admin.plain('mailIn.security'),
      user: await this.admin.nullable('mailIn.user'),
      password: await this.admin.secret('mailIn.password'),
      folder: await this.admin.plain('mailIn.folder'),
      address: await this.admin.nullable('mailIn.address'),
      authservId: await this.admin.nullable('mailIn.authservId'),
      intervalMinutes: await this.admin.plain('mailIn.intervalMinutes'),
      afterProcessing: await this.admin.plain('mailIn.afterProcessing'),
      processedFolder: await this.admin.plain('mailIn.processedFolder'),
    }

    return {
      configured:
        view.host.value !== null &&
        view.user.value !== null &&
        view.password.set &&
        view.address.value !== null &&
        view.authservId.value !== null,
      ...view,
      lastPoll:
        last === null
          ? null
          : { at: last.at.toISOString(), result: last.result, processed: last.processed },
    }
  }

  /** Enregistre la section ; un mot de passe est requis quand aucun n'est encore posé. */
  async save(input: InboundMailSettingsInput, actor: SettingsActor): Promise<void> {
    if (input.password === undefined && !(await this.settings.secretState('mailIn.password')).set) {
      throw new SettingsRefusal('secret_required')
    }
    await refuseMovedSecret(this.settings, 'mailIn', input)
    const changes: SettingChange[] = [
      { key: 'mailIn.enabled', value: input.enabled },
      { key: 'mailIn.host', value: input.host },
      { key: 'mailIn.port', value: input.port },
      { key: 'mailIn.security', value: input.security },
      { key: 'mailIn.user', value: input.user },
      { key: 'mailIn.folder', value: input.folder },
      { key: 'mailIn.address', value: input.address.toLowerCase() },
      { key: 'mailIn.authservId', value: input.authservId },
      { key: 'mailIn.intervalMinutes', value: input.intervalMinutes },
      { key: 'mailIn.afterProcessing', value: input.afterProcessing },
      { key: 'mailIn.processedFolder', value: input.processedFolder },
    ]
    if (input.password !== undefined) {
      changes.push({ key: 'mailIn.password', secret: input.password })
    }
    await this.admin.write('mailIn', changes, actor)
  }

  /** Se connecte, lit l'état du dossier, se déconnecte ; rend la classe du résultat, jamais le texte d'un serveur. */
  async test(actor: SettingsActor): Promise<InboundTestResult> {
    const config = await this.config()
    const result = config === null ? 'not_configured' : await this.probe(config)
    await this.audit.record({
      actorId: actor.userId,
      action: 'settings.mail_in_test',
      targetType: 'settings',
      data: { result },
      ip: actor.ip,
    })

    return result
  }

  private async probe(config: InboundMailConfig): Promise<InboundTestResult> {
    try {
      const session = await this.open(config)
      try {
        await session.status()
      } finally {
        await session.close().catch(() => undefined)
      }

      return 'ok'
    } catch (error) {
      return classifyMailboxFailure(error)
    }
  }
}
