// -- Imports bibliothèques --
import type { PlainSettingKey, SecretSettingKey, SettingSource, SettingValues } from '@jalon/shared'

/** Ligne de la table des réglages telle que le dépôt la rend. */
export type SettingRow = {
  key: string
  value: unknown
  sealed: string | null
  updatedAt: Date
}

/** Valeur effective d'un réglage et son origine : l'environnement, la base, le défaut, ou rien. */
export type ResolvedSetting<K extends PlainSettingKey> = {
  value: SettingValues[K] | undefined
  source: SettingSource
}

/** État d'un secret : posé ou non, depuis quand (`null` pour l'environnement) et d'où il vient. */
export type SecretState = { set: boolean; setAt: Date | null; source: SettingSource }

/** Une écriture : une valeur (ou `null` pour revenir au défaut), ou un secret (ou `null` pour l'effacer). */
export type SettingChange =
  { key: PlainSettingKey; value: unknown } | { key: SecretSettingKey; secret: string | null }

/** Le chiffrement des secrets est impossible : `APP_ENCRYPTION_KEY` est absente. */
export class SecretKeyMissingError extends Error {
  constructor() {
    super('APP_ENCRYPTION_KEY absente')
    this.name = 'SecretKeyMissingError'
  }
}

/** Une écriture refusée : un réglage est imposé par l'environnement, ou une valeur requise manque. */
export class SettingsRefusal extends Error {
  constructor(readonly reason: 'locked' | 'secret_required') {
    super(reason)
    this.name = 'SettingsRefusal'
  }
}
