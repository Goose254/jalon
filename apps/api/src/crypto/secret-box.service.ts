// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { open, seal } from './secret-box.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

/** Quelle clé ouvre une valeur : l'actuelle, l'ancienne (rotation en cours) ou aucune. */
export type SealedState = 'current' | 'previous' | 'unreadable'

const toKey = (encoded: string | undefined): Buffer | null =>
  encoded === undefined ? null : Buffer.from(encoded, 'base64')

/**
 * Chiffrement des secrets au repos avec `APP_ENCRYPTION_KEY` ; sans clé, toute utilisation échoue. Pendant une
 * rotation, `APP_ENCRYPTION_KEY_PREVIOUS` reste acceptée en lecture ; les écritures n'emploient jamais que la clé
 * actuelle.
 */
@Injectable()
export class SecretBoxService {
  private readonly key: Buffer | null
  private readonly previousKey: Buffer | null

  constructor(@Inject(APP_CONFIG) config: Env) {
    this.key = toKey(config.APP_ENCRYPTION_KEY)
    this.previousKey = toKey(config.APP_ENCRYPTION_KEY_PREVIOUS)
  }

  seal(plaintext: string): string {
    return seal(plaintext, this.requireKey())
  }

  /** Ouvre avec la clé actuelle, puis avec l'ancienne ; lève une erreur quand ni l'une ni l'autre ne convient. */
  open(sealed: string): string {
    const key = this.requireKey()
    try {
      return open(sealed, key)
    } catch (error) {
      if (this.previousKey === null) {
        throw error
      }

      return open(sealed, this.previousKey)
    }
  }

  /** La clé qui ouvre la valeur, sans en rendre le contenu. */
  stateOf(sealed: string): SealedState {
    const key = this.requireKey()
    if (this.opens(sealed, key)) {
      return 'current'
    }

    return this.previousKey !== null && this.opens(sealed, this.previousKey)
      ? 'previous'
      : 'unreadable'
  }

  /** Vrai quand une ancienne clé est configurée : une rotation est en cours ou à terminer. */
  hasPreviousKey(): boolean {
    return this.previousKey !== null
  }

  private opens(sealed: string, key: Buffer): boolean {
    try {
      open(sealed, key)

      return true
    } catch {
      return false
    }
  }

  private requireKey(): Buffer {
    if (this.key === null) {
      throw new Error(
        'APP_ENCRYPTION_KEY est absente : impossible de chiffrer ou de déchiffrer un secret.',
      )
    }

    return this.key
  }
}
