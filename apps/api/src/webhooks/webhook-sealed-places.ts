// -- Imports internes --
import type { SealedPlace } from '../crypto/sealed-place.js'

/** Secrets de signature des webhooks sortants. */
export const WEBHOOK_SEALED_PLACES: readonly SealedPlace[] = [
  {
    id: 'webhook.secret',
    table: 'webhook',
    column: 'secret_sealed',
    idColumn: 'id',
    sealedBy: ['webhooks/webhook.service.ts'],
  },
]
