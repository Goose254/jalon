// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { REFRESH_RETRY_WINDOW_S } from './oauth.constants.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { hashToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const PREFIX = 'jalon:oauth-refresh-retry:'

/** La paire délivrée par un échange, et ce qui la lie : le client, la connexion, l'instant de l'échange. */
export type RotationRecord = {
  clientId: string
  connectionId: string
  access: string
  refresh: string
  issuedAt: number
}

const recordSchema = z
  .object({
    clientId: z.string(),
    connectionId: z.string(),
    access: z.string(),
    refresh: z.string(),
    issuedAt: z.number(),
  })
  .strict()

/**
 * Le souvenir du dernier échange d'un jeton de rafraîchissement, le temps qu'un client dont la réponse s'est perdue
 * réessaie : la paire délivrée, scellée par la clé de chiffrement de l'instance, sous l'empreinte de l'ancien jeton, et
 * effacée par Valkey au bout du délai. Sans clé de chiffrement, rien n'est gardé et tout second usage révoque.
 */
@Injectable()
export class RefreshRetryStore {
  private readonly logger = new Logger(RefreshRetryStore.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'APP_ENCRYPTION_KEY'>,
    private readonly box: SecretBoxService,
    private readonly valkey: ValkeyService,
  ) {}

  /** Retient la paire délivrée en échange de `previous` ; une panne ici ne fait que retirer le délai de reprise. */
  async remember(previous: string, record: RotationRecord): Promise<void> {
    if (this.config.APP_ENCRYPTION_KEY === undefined) {
      return
    }
    try {
      await this.valkey.client.set(
        `${PREFIX}${hashToken(previous)}`,
        this.box.seal(JSON.stringify(record)),
        'EX',
        REFRESH_RETRY_WINDOW_S,
      )
    } catch (error) {
      this.logger.warn(
        `Échange de jeton non retenu : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
      )
    }
  }

  /** La paire délivrée en échange de `previous` pendant le délai, ou `null`. */
  async recall(previous: string): Promise<RotationRecord | null> {
    if (this.config.APP_ENCRYPTION_KEY === undefined) {
      return null
    }
    try {
      const sealed = await this.valkey.client.get(`${PREFIX}${hashToken(previous)}`)
      if (sealed === null) {
        return null
      }
      const parsed = recordSchema.safeParse(JSON.parse(this.box.open(sealed)))

      return parsed.success ? parsed.data : null
    } catch {
      return null
    }
  }
}
