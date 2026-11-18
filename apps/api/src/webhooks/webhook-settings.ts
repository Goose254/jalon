// -- Imports bibliothèques --
import type { LookupFunction } from 'node:net'

import { Inject, Injectable, Optional } from '@nestjs/common'

// -- Imports internes --
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import type { AddressPolicy } from '../outbound/address-policy.js'
import { outboundPolicyOf } from '../outbound/outbound-policy.js'

/** Réglages que les tests remplacent (délai, politique d'adresse, résolution de noms) ; absents en production. */
export const WEBHOOK_TUNING = Symbol('WEBHOOK_TUNING')

export type WebhookTuning = {
  timeoutMs?: number
  policy?: AddressPolicy
  lookup?: LookupFunction
  disableAfter?: number
}

const DEFAULT_TIMEOUT_MS = 5_000

/** Les règles d'envoi et de validation des webhooks, lues au moment de s'en servir. */
@Injectable()
export class WebhookSettings {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    @Optional() @Inject(WEBHOOK_TUNING) private readonly tuning: WebhookTuning = {},
  ) {}

  get policy(): AddressPolicy {
    return this.tuning.policy ?? outboundPolicyOf(this.config)
  }

  get timeoutMs(): number {
    return this.tuning.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  get lookup(): LookupFunction | undefined {
    return this.tuning.lookup
  }

  /** Nombre d'abandons consécutifs après lequel un webhook est désactivé. */
  get disableAfter(): number {
    return this.tuning.disableAfter ?? this.config.WEBHOOK_DISABLE_AFTER
  }
}
