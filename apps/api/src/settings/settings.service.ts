// -- Imports bibliothèques --
import { SETTING_DEFAULTS, isSecretSettingKey, secretSchema, settingSchemas } from '@jalon/shared'
import type { PlainSettingKey, SecretSettingKey, SettingKey, SettingValues } from '@jalon/shared'
import { Inject, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { environmentSettings } from './setting-env.js'
import type { EnvironmentSettings } from './setting-env.js'
import { SettingRepo } from './setting.repo.js'
import type { RowWrite } from './setting.repo.js'
import { SecretKeyMissingError } from './settings.types.js'
import type { ResolvedSetting, SecretState, SettingChange, SettingRow } from './settings.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Compteur que chaque écriture relève : les autres processus voient qu'ils doivent relire la base. */
const VERSION_KEY = 'jalon:settings:version'

/** Durée de gardé d'une lecture quand Valkey ne dit pas si elle est à jour. */
const FALLBACK_TTL_MS = 5000

type Snapshot = { rows: Map<string, SettingRow>; version: string | null; at: number }

/**
 * Lecture des réglages de l'instance par un seul point. Précédence : une variable d'environnement présente gagne et
 * verrouille le réglage ; sinon la valeur de la base ; sinon le défaut. Les lectures sont gardées en mémoire et
 * invalidées par chaque écriture, dans ce processus aussitôt et dans les autres par un compteur de Valkey. Un secret
 * n'est jamais rendu que par `secretValue`, réservée aux services qui s'en servent.
 */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name)
  private readonly environment: EnvironmentSettings
  private snapshot: Snapshot | null = null

  constructor(
    @Inject(APP_CONFIG) config: Env,
    private readonly repo: SettingRepo,
    private readonly valkey: ValkeyService,
    private readonly box: SecretBoxService,
  ) {
    this.environment = environmentSettings(config, (process.env['MAIL_FROM'] ?? '') !== '')
  }

  /** Vrai quand une variable d'environnement impose ce réglage : l'interface ne le modifie pas. */
  isLocked(key: SettingKey): boolean {
    return this.environment.locked.has(key)
  }

  /** Valeur effective d'un réglage et son origine. */
  async resolve<K extends PlainSettingKey>(key: K): Promise<ResolvedSetting<K>> {
    if (this.environment.locked.has(key)) {
      const value = this.environment.values[key]

      return { value: (value ?? undefined) as SettingValues[K] | undefined, source: 'environment' }
    }
    const stored = this.parse(key, (await this.rows()).get(key))
    if (stored !== undefined) {
      return { value: stored, source: 'database' }
    }
    const fallback = (SETTING_DEFAULTS as Partial<SettingValues>)[key]

    return fallback === undefined
      ? { value: undefined, source: 'unset' }
      : { value: fallback as SettingValues[K], source: 'default' }
  }

  /** Valeur effective seule. */
  async value<K extends PlainSettingKey>(key: K): Promise<SettingValues[K] | undefined> {
    return (await this.resolve(key)).value
  }

  /** Un secret posé ou non, sans sa valeur. */
  async secretState(key: SecretSettingKey): Promise<SecretState> {
    if (this.environment.locked.has(key)) {
      return {
        set: this.environment.secrets[key] !== undefined,
        setAt: null,
        source: 'environment',
      }
    }
    const row = (await this.rows()).get(key)

    return row?.sealed
      ? { set: true, setAt: row.updatedAt, source: 'database' }
      : { set: false, setAt: null, source: 'unset' }
  }

  /** La valeur d'un secret, pour le service qui s'en sert : jamais pour une réponse, un journal ou un audit. */
  async secretValue(key: SecretSettingKey): Promise<string | undefined> {
    if (this.environment.locked.has(key)) {
      return this.environment.secrets[key]
    }
    const sealed = (await this.rows()).get(key)?.sealed
    if (!sealed) {
      return undefined
    }
    try {
      return this.box.open(sealed)
    } catch {
      this.logger.error(`Secret ${key} illisible : la clé de chiffrement a changé.`)

      return undefined
    }
  }

  /** Date de la dernière écriture de l'ensemble donné, ou `null`. */
  async lastChange(): Promise<Date | null> {
    const dates = [...(await this.rows()).values()].map((row) => row.updatedAt.getTime())

    return dates.length === 0 ? null : new Date(Math.max(...dates))
  }

  /** Écrit les changements d'un seul bloc puis invalide la lecture, ici et dans les autres processus. */
  async apply(changes: readonly SettingChange[], actorId: string | null): Promise<void> {
    const writes: RowWrite[] = changes.map((change) => {
      if ('secret' in change) {
        if (change.secret === null) {
          return { key: change.key, remove: true }
        }

        return { key: change.key, sealed: this.seal(secretSchema.parse(change.secret)) }
      }
      if (change.value === null) {
        return { key: change.key, remove: true }
      }

      return { key: change.key, value: settingSchemas[change.key].parse(change.value) }
    })
    await this.repo.apply(writes, actorId, new Date())
    await this.invalidate()
  }

  /** Oublie la lecture gardée ici et prévient les autres processus. */
  async invalidate(): Promise<void> {
    this.snapshot = null
    try {
      await this.valkey.client.incr(VERSION_KEY)
    } catch {
      // Valkey indisponible : les autres processus relisent au plus tard à la fin du délai de garde.
    }
  }

  private seal(plaintext: string): string {
    try {
      return this.box.seal(plaintext)
    } catch {
      throw new SecretKeyMissingError()
    }
  }

  private parse<K extends PlainSettingKey>(
    key: K,
    row: SettingRow | undefined,
  ): SettingValues[K] | undefined {
    if (row === undefined || row.value === null || isSecretSettingKey(key)) {
      return undefined
    }
    const parsed = settingSchemas[key].safeParse(row.value)
    if (!parsed.success) {
      this.logger.warn(`Réglage ${key} invalide en base : ignoré.`)

      return undefined
    }

    return parsed.data as SettingValues[K]
  }

  private async rows(): Promise<Map<string, SettingRow>> {
    const now = Date.now()
    let version: string | null = null
    let known = true
    try {
      version = await this.valkey.client.get(VERSION_KEY)
    } catch {
      known = false
    }
    const cached = this.snapshot
    if (
      cached !== null &&
      (known ? cached.version === version : now - cached.at < FALLBACK_TTL_MS)
    ) {
      return cached.rows
    }
    const rows = new Map((await this.repo.findAll()).map((row) => [row.key, row]))
    this.snapshot = { rows, version: known ? version : null, at: now }

    return rows
  }
}
