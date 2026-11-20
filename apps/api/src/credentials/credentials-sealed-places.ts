// -- Imports internes --
import type { SealedPlace, TransientSealedUse } from '../crypto/sealed-place.js'

/** Secrets des applications d'authentification (TOTP). */
export const CREDENTIALS_SEALED_PLACES: readonly SealedPlace[] = [
  {
    id: 'totp.secret',
    table: 'totp_credential',
    column: 'secret_encrypted',
    idColumn: 'user_id',
    sealedBy: ['credentials/totp.service.ts'],
  },
]

/** Le secret de remplacement attend sa confirmation dans Valkey pendant dix minutes, puis disparaît. */
export const CREDENTIALS_TRANSIENT_SEALED_USES: readonly TransientSealedUse[] = [
  { id: 'totp.replacement', sealedBy: ['credentials/totp.service.ts'] },
]
