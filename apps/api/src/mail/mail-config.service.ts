// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE } from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import type { DatePreferences, MailContext } from './mail.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { localeFor, messagesFor } from '../i18n/messages.js'
import { SettingsService } from '../settings/settings.service.js'

/** Un nom d'expéditeur sans caractère spécial s'écrit sans guillemets. */
const SIMPLE_NAME: RegExp = /^[\p{L}\p{N} ._-]+$/u

/** Où partent les courriels : l'adresse de l'environnement, ou les réglages de l'interface. */
export type MailRoute =
  | { source: 'environment'; url: string }
  | {
      source: 'database'
      host: string
      port: number
      security: 'none' | 'starttls' | 'tls'
      user: string | null
      password: string | null
    }

/** Réglages du courrier et de la mise en forme des courriels, lus au moment de l'envoi. */
@Injectable()
export class MailConfigService {
  private formatter: { key: string; format: Intl.DateTimeFormat } | null = null

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly settings: SettingsService,
  ) {}

  /** Le serveur de courrier réglé, ou `null` quand il n'y en a pas. */
  async route(): Promise<MailRoute | null> {
    if (this.settings.isLocked('mail.host')) {
      return this.config.SMTP_URL === undefined
        ? null
        : { source: 'environment', url: this.config.SMTP_URL }
    }
    const host = await this.settings.value('mail.host')
    if (host === undefined) {
      return null
    }

    return {
      source: 'database',
      host,
      port: (await this.settings.value('mail.port')) ?? 587,
      security: (await this.settings.value('mail.security')) ?? 'starttls',
      user: (await this.settings.value('mail.user')) ?? null,
      password: (await this.settings.secretValue('mail.password')) ?? null,
    }
  }

  /** L'expéditeur au format `Nom <adresse>`. */
  async sender(): Promise<string> {
    if (this.settings.isLocked('mail.fromAddress')) {
      return this.config.MAIL_FROM
    }
    const address = (await this.settings.value('mail.fromAddress')) ?? 'jalon@localhost'
    const name =
      (await this.settings.value('mail.fromName')) ??
      (await this.settings.value('instance.name')) ??
      'Jalon'

    return `${SIMPLE_NAME.test(name) ? name : `"${name}"`} <${address}>`
  }

  /**
   * Nom de l'instance, langue et formateur de dates des courriels : fuseau, format et langue des réglages, ou ceux de
   * la personne destinataire quand elle en a choisi.
   */
  async context(preferences: DatePreferences = {}): Promise<MailContext> {
    const timeZone =
      preferences.timeZone ?? (await this.settings.value('instance.timezone')) ?? 'Europe/Paris'
    const dateFormat =
      preferences.dateFormat ?? (await this.settings.value('instance.dateFormat')) ?? 'long'
    const language =
      preferences.language ?? (await this.settings.value('instance.language')) ?? DEFAULT_LANGUAGE
    const key = `${timeZone}|${dateFormat}|${language}`
    if (this.formatter?.key !== key) {
      this.formatter = {
        key,
        format: new Intl.DateTimeFormat(localeFor(language), {
          dateStyle: dateFormat,
          timeStyle: 'short',
          timeZone,
        }),
      }
    }
    const { format } = this.formatter

    return {
      instanceName: (await this.settings.value('instance.name')) ?? 'Jalon',
      language,
      messages: messagesFor(language),
      formatDate: (date: Date): string => format.format(date),
      preferencesUrl: `${this.config.APP_ORIGIN}/compte/notifications`,
    }
  }
}
