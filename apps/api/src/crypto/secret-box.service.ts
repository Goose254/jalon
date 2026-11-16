// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { open, seal } from './secret-box.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

/** Chiffrement des secrets au repos avec `APP_ENCRYPTION_KEY` ; sans clé, toute utilisation échoue. */
@Injectable()
export class SecretBoxService {
  private readonly key: Buffer | null

  constructor(@Inject(APP_CONFIG) config: Env) {
    this.key =
      config.APP_ENCRYPTION_KEY === undefined
        ? null
        : Buffer.from(config.APP_ENCRYPTION_KEY, 'base64')
  }

  seal(plaintext: string): string {
    return seal(plaintext, this.requireKey())
  }

  open(sealed: string): string {
    return open(sealed, this.requireKey())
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
