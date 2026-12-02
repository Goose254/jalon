// -- Imports internes --
import type { TransientSealedUse } from '../crypto/sealed-place.js'

/** La paire de jetons tout juste délivrée attend une éventuelle reprise dans Valkey pendant trente secondes. */
export const OAUTH_TRANSIENT_SEALED_USES: readonly TransientSealedUse[] = [
  { id: 'oauth.refresh_retry', sealedBy: ['oauth/refresh-retry.store.ts'] },
]
