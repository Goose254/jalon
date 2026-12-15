// -- Imports bibliothèques --
import type {
  GeneralSettingsInput,
  MailSettingsInput,
  MailTestResult,
  OidcSettingsInput,
  OidcTestResult,
  PlainSettingKey,
  SecretSettingKey,
  SecretView,
  SettingKey,
  SettingValues,
  SettingView,
  SettingsView,
} from '@jalon/shared'
import { SETTING_DEFAULTS } from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { refuseMovedSecret } from './secret-move.js'
import { environmentItems } from './settings-view.js'
import { SettingsService } from './settings.service.js'
import { SettingsRefusal } from './settings.types.js'
import type { SecretState, SettingChange } from './settings.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { JsonValue } from '../audit/audit.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { MailService } from '../mail/mail.service.js'
import { testMail } from '../mail/mail.templates.js'
import { OidcProviderService } from '../oidc/oidc-provider.service.js'
import { OIDC_CALLBACK_PATH } from '../oidc/oidc.constants.js'

/** D'où vient l'écriture : un administrateur connecté, ou l'installation (sans compte). */
export type SettingsActor = { userId: string | null; via: 'admin' | 'setup'; ip: string | null }

const MAIL_KEYS: readonly SettingKey[] = [
  'mail.host',
  'mail.port',
  'mail.security',
  'mail.user',
  'mail.password',
  'mail.fromName',
  'mail.fromAddress',
]

/** Réglages non secrets dont la valeur n'entre pas dans le journal : seule la clé y figure. */
const AUDIT_HIDDEN: readonly SettingKey[] = ['oidc.clientId']

/**
 * Lecture et écriture des réglages par section pour l'administration et pour l'installation. Chaque écriture refuse
 * ce que l'environnement impose, chiffre les secrets et inscrit au journal les clés changées, les valeurs non
 * secrètes et le sort des secrets, jamais un secret.
 */
@Injectable()
export class SettingsAdminService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly oidc: OidcProviderService,
  ) {}

  async view(): Promise<SettingsView> {
    const [name, timezone, dateFormat, language] = await Promise.all([
      this.plain('instance.name'),
      this.plain('instance.timezone'),
      this.plain('instance.dateFormat'),
      this.plain('instance.language'),
    ])
    const mail = {
      host: await this.nullable('mail.host'),
      port: await this.nullable('mail.port'),
      security: await this.nullable('mail.security'),
      user: await this.nullable('mail.user'),
      password: await this.secret('mail.password'),
      fromName: await this.nullable('mail.fromName'),
      fromAddress: await this.nullable('mail.fromAddress'),
    }
    const sso = {
      issuer: await this.nullable('oidc.issuer'),
      clientId: await this.nullable('oidc.clientId'),
      clientSecret: await this.secret('oidc.clientSecret'),
      buttonLabel: await this.plain('oidc.buttonLabel'),
      accessRequests: await this.plain('oidc.accessRequests'),
    }

    return {
      general: { name, timezone, dateFormat, language },
      mail: { configured: mail.host.value !== null, ...mail },
      sso: {
        configured:
          sso.issuer.value !== null && sso.clientId.value !== null && sso.clientSecret.set,
        ...sso,
        callbackUrl: new URL(OIDC_CALLBACK_PATH, this.config.APP_ORIGIN).href,
      },
      environment: {
        appOrigin: this.config.APP_ORIGIN,
        nodeEnv: this.config.NODE_ENV,
        items: environmentItems(this.config),
      },
    }
  }

  async saveGeneral(input: GeneralSettingsInput, actor: SettingsActor): Promise<void> {
    await this.write(
      'general',
      [
        { key: 'instance.name', value: input.name },
        { key: 'instance.timezone', value: input.timezone },
        { key: 'instance.dateFormat', value: input.dateFormat },
        ...(input.language ? [{ key: 'instance.language' as const, value: input.language }] : []),
      ],
      actor,
    )
  }

  async saveMail(input: MailSettingsInput, actor: SettingsActor): Promise<void> {
    const fromName = input.fromName === '' ? null : input.fromName
    const changes: SettingChange[] = []
    if (this.settings.isLocked('mail.host')) {
      await this.assertUnchanged([
        ['mail.host', input.host],
        ['mail.port', input.port],
        ['mail.user', input.user],
      ])
      if (input.password !== undefined) {
        throw new SettingsRefusal('locked')
      }
    } else {
      await refuseMovedSecret(this.settings, 'mail', input)
      changes.push(
        { key: 'mail.host', value: input.host },
        { key: 'mail.port', value: input.port },
        { key: 'mail.security', value: input.security },
        { key: 'mail.user', value: input.user },
      )
      if (input.user === null) {
        changes.push({ key: 'mail.password', secret: null })
      } else if (input.password !== undefined) {
        changes.push({ key: 'mail.password', secret: input.password })
      }
    }
    if (this.settings.isLocked('mail.fromAddress')) {
      await this.assertUnchanged([
        ['mail.fromName', fromName],
        ['mail.fromAddress', input.fromAddress],
      ])
    } else {
      changes.push(
        { key: 'mail.fromName', value: fromName },
        { key: 'mail.fromAddress', value: input.fromAddress },
      )
    }
    await this.write('mail', changes, actor)
  }

  async clearMail(actor: SettingsActor): Promise<void> {
    this.refuseLocked(MAIL_KEYS)
    await this.write(
      'mail',
      [
        { key: 'mail.host', value: null },
        { key: 'mail.port', value: null },
        { key: 'mail.security', value: null },
        { key: 'mail.user', value: null },
        { key: 'mail.fromName', value: null },
        { key: 'mail.fromAddress', value: null },
        { key: 'mail.password', secret: null },
      ],
      actor,
    )
  }

  async saveSso(input: OidcSettingsInput, actor: SettingsActor): Promise<void> {
    const changes: SettingChange[] = [
      { key: 'oidc.buttonLabel', value: input.buttonLabel },
      { key: 'oidc.accessRequests', value: input.accessRequests },
    ]
    if (this.settings.isLocked('oidc.issuer')) {
      const issuer = await this.settings.value('oidc.issuer')
      const clientId = await this.settings.value('oidc.clientId')
      if (
        input.issuer !== issuer ||
        input.clientId !== clientId ||
        input.clientSecret !== undefined
      ) {
        throw new SettingsRefusal('locked')
      }
    } else {
      if (
        input.clientSecret === undefined &&
        !(await this.settings.secretState('oidc.clientSecret')).set
      ) {
        throw new SettingsRefusal('secret_required')
      }
      changes.push(
        { key: 'oidc.issuer', value: input.issuer },
        { key: 'oidc.clientId', value: input.clientId },
      )
      if (input.clientSecret !== undefined) {
        changes.push({ key: 'oidc.clientSecret', secret: input.clientSecret })
      }
    }
    await this.write('sso', changes, actor)
  }

  async clearSso(actor: SettingsActor): Promise<void> {
    this.refuseLocked(['oidc.issuer', 'oidc.clientId', 'oidc.clientSecret'])
    await this.write(
      'sso',
      [
        { key: 'oidc.issuer', value: null },
        { key: 'oidc.clientId', value: null },
        { key: 'oidc.clientSecret', secret: null },
      ],
      actor,
    )
  }

  /** Envoie un message d'essai et n'en rend que la classe du résultat. */
  async testMail(to: string, actor: SettingsActor): Promise<MailTestResult> {
    const context = await this.mail.contextFor(actor.userId)
    const result = await this.mail.probe(testMail(to, context, new Date()))
    await this.audit.record({
      actorId: actor.userId,
      action: 'settings.mail_test',
      targetType: 'settings',
      data: { result, via: actor.via },
      ip: actor.ip,
    })

    return result
  }

  /** Essaie un émetteur (celui du corps, sinon celui qui est réglé) et n'en rend que la classe du résultat. */
  async testSso(issuer: string | undefined, actor: SettingsActor): Promise<OidcTestResult> {
    const target = issuer ?? (await this.settings.value('oidc.issuer'))
    const result =
      target === undefined
        ? 'not_configured'
        : await this.oidc.probe(
            target,
            issuer === undefined && this.settings.isLocked('oidc.issuer'),
          )
    await this.audit.record({
      actorId: actor.userId,
      action: 'settings.sso_test',
      targetType: 'settings',
      data: { result },
      ip: actor.ip,
    })

    return result
  }

  /** Une valeur imposée par l'environnement ne change pas : la renvoyer telle quelle est permis, la modifier non. */
  private async assertUnchanged(
    pairs: readonly (readonly [PlainSettingKey, unknown])[],
  ): Promise<void> {
    for (const [key, value] of pairs) {
      if (((await this.settings.value(key)) ?? null) !== (value ?? null)) {
        throw new SettingsRefusal('locked')
      }
    }
  }

  private refuseLocked(keys: readonly SettingKey[]): void {
    if (keys.some((key) => this.settings.isLocked(key))) {
      throw new SettingsRefusal('locked')
    }
  }

  /** Écrit les changements d'une section et les inscrit au journal, sans jamais un secret. */
  async write(
    section: string,
    changes: readonly SettingChange[],
    actor: SettingsActor,
  ): Promise<void> {
    await this.settings.apply(changes, actor.userId)
    const values: Record<string, unknown> = {}
    const secrets: Record<string, 'set' | 'cleared'> = {}
    for (const change of changes) {
      if ('secret' in change) {
        secrets[change.key] = change.secret === null ? 'cleared' : 'set'
      } else if (!AUDIT_HIDDEN.includes(change.key)) {
        values[change.key] = change.value
      }
    }
    await this.audit.record({
      actorId: actor.userId,
      action: 'settings.update',
      targetType: 'settings',
      targetId: section,
      data: {
        section,
        via: actor.via,
        keys: changes.map((change) => change.key),
        values: values as JsonValue,
        secrets,
      },
      ip: actor.ip,
    })
  }

  /** Un réglage qui a toujours une valeur : celle de l'environnement, de la base ou le défaut. */
  async plain<K extends PlainSettingKey>(key: K): Promise<SettingView<SettingValues[K]>> {
    const resolved = await this.settings.resolve(key)
    const fallback = (SETTING_DEFAULTS as Partial<SettingValues>)[key]

    return {
      value: (resolved.value ?? fallback) as SettingValues[K],
      source: resolved.source,
      locked: this.settings.isLocked(key),
    }
  }

  /** Un réglage qui peut manquer : `null` alors. */
  async nullable<K extends PlainSettingKey>(key: K): Promise<SettingView<SettingValues[K] | null>> {
    const resolved = await this.settings.resolve(key)

    return {
      value: resolved.value ?? null,
      source: resolved.source,
      locked: this.settings.isLocked(key),
    }
  }

  async secret(key: SecretSettingKey): Promise<SecretView> {
    const state: SecretState = await this.settings.secretState(key)

    return {
      set: state.set,
      setAt: state.setAt === null ? null : state.setAt.toISOString(),
      source: state.source,
      locked: this.settings.isLocked(key),
    }
  }
}
