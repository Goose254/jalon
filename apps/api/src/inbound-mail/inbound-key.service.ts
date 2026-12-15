// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { replyAddress } from './mail-address.js'
import { inboundKeyFrom, ownMailTag, signReply } from './reply-token.js'
import type { InboundKey } from './reply-token.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { SettingsService } from '../settings/settings.service.js'

/**
 * Clé du courriel entrant, dérivée de `APP_ENCRYPTION_KEY` (absente sans elle), et ce qu'en tirent les courriels
 * sortants : la marque du courrier de l'instance et l'adresse de réponse d'une notification.
 */
@Injectable()
export class InboundKeyService {
  readonly key: InboundKey | null

  constructor(
    @Inject(APP_CONFIG) config: Env,
    private readonly settings: SettingsService,
  ) {
    this.key =
      config.APP_ENCRYPTION_KEY === undefined ? null : inboundKeyFrom(config.APP_ENCRYPTION_KEY)
  }

  /** Valeur de l'en-tête qui marque un courriel de l'instance ; `null` sans clé. */
  ownMailTag(): string | null {
    return this.key === null ? null : ownMailTag(this.key)
  }

  /**
   * Adresse de réponse d'une notification sur un ticket pour un compte, quand le courriel entrant est activé et que
   * l'adresse de base est posée ; `undefined` sinon.
   */
  async replyTo(
    userId: string,
    issueId: string,
    now: Date = new Date(),
  ): Promise<string | undefined> {
    if (this.key === null || (await this.settings.value('mailIn.enabled')) !== true) {
      return undefined
    }
    const base = await this.settings.value('mailIn.address')

    return base === undefined
      ? undefined
      : replyAddress(base, signReply(this.key, userId, issueId, now))
  }
}
